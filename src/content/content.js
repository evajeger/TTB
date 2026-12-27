const extApi = globalThis.browser ?? globalThis.chrome;
const localArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

let currentLang = i18n.detectDefaultLang();
const t = (key, vars) => i18n.t(currentLang, key, vars);

let tagMap = {};
let categoryMap = {};
let bannedChannels = new Set();

const DEFAULT_NOTIFY_SETTINGS = { enabled: true, ignore: true, ban: true, bannedChannel: true, mutedTags: [] };
let notifySettings = { ...DEFAULT_NOTIFY_SETTINGS };
let autoNotInterestedEnabled = false;
// Для яких блоків натискати «Нецікаво»: ignore (тег «ігнор») і/або ban (тег «бан» або бан каналу).
let autoNotInterestedFor = { ignore: true, ban: true };
const restoredCards = new WeakMap();

// Теги з увімкненим частковим збігом (ключі нормалізовані так само, як теги на картках).
let partialTagSet = new Set();

// Ключ правила, що підходить до картки: спочатку точний збіг, потім частковий.
function findMatchingTagKey(cardTags) {
  for (const cardTag of cardTags) {
    if (tagMap[cardTag]) return cardTag;
  }
  for (const cardTag of cardTags) {
    for (const key of partialTagSet) {
      if (tagMap[key] && cardTag.includes(key)) return key;
    }
  }
  return null;
}

function normalizeCategoryMap(raw) {
  const map = {};
  if (!raw || typeof raw !== 'object') return map;
  for (const [rawKey, value] of Object.entries(raw)) {
    const key = normalizeTagKey(rawKey);
    if (!key) continue;
    map[key] = {
      label: String(value?.label || rawKey).trim().replace(/\s+/g, ' ') || key,
      mode: normalizeMode(value?.mode)
    };
  }
  return map;
}

function findMatchingCategoryKey(card) {
  return extractCategoryTexts(card).find((category) => categoryMap[category]) || null;
}

// Після зміни режиму часткового збігу знімаємо приховування з карток, які більше не підходять.
function refreshAfterPartialChange() {
  document.querySelectorAll('[data-tag-blocked-key]').forEach((card) => {
    if (isRestoredCard(card)) return;
    if (card.dataset.tagBlockedKey === '__banned_channel__') return;
    const cleanChannel = normalizeChannel(extractChannelName(card));
    if (cleanChannel && bannedChannels.has(cleanChannel)) return;
    if (
      !findMatchingTagKey(extractTagTexts(card)) &&
      !findMatchingCategoryKey(card)
    ) {
      showCard(card);
    }
  });
  filterStreams();
}

function normalizeAutoNotTargets(raw) {
  return { ignore: raw?.ignore !== false, ban: raw?.ban !== false };
}

function normalizeNotifySettings(raw) {
  return {
    enabled: raw?.enabled !== false,
    ignore: raw?.ignore !== false,
    ban: raw?.ban !== false,
    bannedChannel: raw?.bannedChannel !== false,
    mutedTags: Array.isArray(raw?.mutedTags) ? raw.mutedTags.map(normalizeTagKey).filter(Boolean) : []
  };
}

function shouldNotify(type, tagKey) {
  if (!notifySettings.enabled || !notifySettings[type]) return false;
  return !(tagKey && notifySettings.mutedTags.includes(tagKey));
}

let pendingIncrements = {};
let pendingLogs = [];
let pendingBans = new Set();
const seenSessionBlocks = new Set();

let flushTimer = null;
let isFlushing = false;
let filterTimer = null;

function normalizeTagKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('uk');
}

function normalizeMode(mode) {
  return mode === 'ban' ? 'ban' : 'ignore';
}

function normalizeChannel(raw) {
  return String(raw || '').trim().toLowerCase();
}

function areaGet(area, keys) {
  return new Promise((resolve) => {
    if (!area) return resolve({});
    try {
      const maybePromise = area.get(keys, (items) => {
        if (extApi?.runtime?.lastError) return resolve({});
        resolve(items || {});
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then((items) => resolve(items || {}), () => resolve({}));
      }
    } catch {
      resolve({});
    }
  });
}

// Запис у сховище через фоновий скрипт (серіалізовано, див. background.js).
function txCall(name, args) {
  return new Promise((resolve) => {
    try {
      const reply = extApi.runtime.sendMessage({ type: 'TTB_TX', name, args });
      Promise.resolve(reply).then(
        (res) => resolve(res?.ok ? { ok: true, result: res.result } : { ok: false }),
        () => resolve({ ok: false })
      );
    } catch {
      resolve({ ok: false });
    }
  });
}

function areaSet(area, data) {
  return new Promise((resolve) => {
    if (!area) return resolve(false);
    try {
      const maybePromise = area.set(data, () => {
        resolve(!extApi?.runtime?.lastError);
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(() => resolve(true), () => resolve(false));
      }
    } catch {
      resolve(false);
    }
  });
}

async function readStorageLocal() {
  const keys = ['blockedTagStats', 'blockedTags', 'blockedLogs', 'bannedChannels', 'blockedCategories'];
  const src = await areaGet(localArea, keys);

  const stats = {};
  if (src?.blockedTagStats && typeof src.blockedTagStats === 'object') {
    for (const [k, v] of Object.entries(src.blockedTagStats)) {
      const nk = normalizeTagKey(k);
      if (!nk) continue;
      stats[nk] = {
        label: v?.label || nk,
        count: Math.max(Number(stats[nk]?.count) || 0, Number(v?.count) || 0),
        mode: normalizeMode(v?.mode)
      };
    }
  }
  if (!Object.keys(stats).length && Array.isArray(src?.blockedTags)) {
    for (const t of src.blockedTags) {
      const nk = normalizeTagKey(t);
      if (nk && !stats[nk]) {
        stats[nk] = { label: nk, count: 0, mode: 'ignore' };
      }
    }
  }

  const logs = Array.isArray(src?.blockedLogs) ? src.blockedLogs : [];
  const bans = new Set(
    Array.isArray(src?.bannedChannels)
      ? src.bannedChannels.map(normalizeChannel).filter(Boolean)
      : []
  );

  return { stats, logs, bans, categories: normalizeCategoryMap(src?.blockedCategories) };
}

function dedupeBanLogs(entries) {
  const byChannel = new Map();

  for (const entry of entries) {
    if (entry?.action !== 'ban') continue;
    const chKey = normalizeChannel(entry?.channel);
    if (!chKey) continue;

    const ts = Number(entry?.blockedAt) || 0;
    const tag = normalizeTagKey(entry?.tag);
    const prev = byChannel.get(chKey);

    if (!prev || ts >= (Number(prev.blockedAt) || 0)) {
      byChannel.set(chKey, {
        channel: String(entry.channel || chKey).trim(),
        tag: tag || prev?.tag || '',
        action: 'ban',
        blockedAt: ts || Date.now()
      });
    }
  }

  return [...byChannel.values()].sort(
    (a, b) => (Number(b.blockedAt) || 0) - (Number(a.blockedAt) || 0)
  );
}

function extractChannelName(card) {
  const candidates = [
    card.querySelector('a[data-a-target="preview-card-channel-link"]'),
    card.querySelector('a[data-test-selector="sad-card-channel"]'),
    ...card.querySelectorAll('a[href^="/"]')
  ].filter(Boolean);
  for (const link of candidates) {
    const channel = extractChannelFromHref(link.getAttribute('href') || '');
    if (channel) return channel;
  }
  return null;
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    if (isFlushing) {
      scheduleFlush();
      return;
    }

    const increments = pendingIncrements;
    const newLogs = pendingLogs;
    const newBans = [...pendingBans];

    pendingIncrements = {};
    pendingLogs = [];
    pendingBans.clear();

    if (
      Object.keys(increments).length === 0 &&
      newLogs.length === 0 &&
      newBans.length === 0
    ) {
      return;
    }

    isFlushing = true;
    try {
      const res = await txCall('applyDeltas', { increments, logs: newLogs, bans: newBans });
      if (!res.ok) {
        for (const [key, addCount] of Object.entries(increments)) {
          pendingIncrements[key] = (pendingIncrements[key] || 0) + addCount;
        }
        pendingLogs.unshift(...newLogs);
        for (const ch of newBans) pendingBans.add(ch);
        console.warn('[TwitchTagBlocker] Не вдалося записати дані в storage.local');
      }
    } finally {
      isFlushing = false;
    }
  }, 800);
}

function findStreamCards() {
  const cards = new Set();
  document.querySelectorAll('article').forEach((el) => cards.add(el));
  document
    .querySelectorAll(
      '[data-target="directory-first-line"] > div, [class*="shelf-card"], [data-a-target*="preview-card"]'
    )
    .forEach((el) => {
      const container = el.closest('article') || el.closest('[data-a-target*="card"]') || el;
      cards.add(container);
    });
  return [...cards];
}

const TAG_SELECTORS = [
  'button.tw-tag',
  'a.tw-tag',
  '[data-a-target*="tag"]',
  'a[href*="/directory/all/tags/"]'
];

const DIRECT_TAG_SELECTOR =
  'button.tw-tag, a.tw-tag, a[href*="/directory/all/tags/"]';

const CATEGORY_SELECTORS = [
  'a[data-a-target="preview-card-game-link"]',
  'a[data-test-selector="GameLink"]',
  'a[href*="/directory/category/"]'
];

const RESERVED_TWITCH_PATHS = new Set([
  'directory',
  'p',
  'settings',
  'wallet',
  'downloads',
  'jobs',
  'turbo',
  'subscriptions',
  'inventory',
  'drops',
  'search',
  'moderator',
  'u',
  'friends',
  'messages',
  'payments',
  'prime',
  'products',
  'store',
  'team',
  'videos',
  'clips',
  'popout'
]);

let lastContextTag = null;
let lastContextChannel = null;
let toastTimer = null;

function extractChannelFromHref(href) {
  if (!href) return null;
  let pathname = '';
  try {
    const url = new URL(href, location.origin);
    if (!/(^|\.)twitch\.tv$/i.test(url.hostname)) return null;
    pathname = url.pathname || '';
  } catch {
    return null;
  }

  const slug = pathname.replace(/^\/+/, '').split('/')[0]?.trim();
  if (!slug) return null;
  if (RESERVED_TWITCH_PATHS.has(slug.toLowerCase())) return null;
  return slug;
}

function extractChannelFromTarget(target) {
  if (!(target instanceof Element)) return null;

  const link = target.closest(
    'a[data-a-target="preview-card-channel-link"], a[data-test-selector="sad-card-channel"], a[href]'
  );
  if (link) {
    const fromLink = extractChannelFromHref(link.getAttribute('href') || '');
    if (fromLink) return fromLink;
  }

  const card = target.closest(
    'article, [data-a-target*="preview-card"], [data-a-target*="card"]'
  );
  if (card) {
    const fromCard = extractChannelName(card);
    if (fromCard) return fromCard;
  }

  return extractChannelFromHref(location.href);
}

function extractTagTexts(card) {
  const texts = new Set();

  for (const sel of TAG_SELECTORS) {
    card.querySelectorAll(sel).forEach((el) => {
      const t = normalizeTagKey(el.innerText || el.textContent);
      if (t) texts.add(t);
    });
  }
  return [...texts];
}

function extractCategoryTexts(card) {
  const texts = new Set();
  for (const selector of CATEGORY_SELECTORS) {
    card.querySelectorAll(selector).forEach((el) => {
      const text = normalizeTagKey(el.innerText || el.textContent);
      if (text) texts.add(text);
    });
  }
  return [...texts];
}

function extractTagFromTarget(target) {
  if (!(target instanceof Element)) return null;

  let el = target.closest(DIRECT_TAG_SELECTOR);
  if (!el) {
    const fallbackEl = target.closest('[data-a-target*="tag"]');
    if (fallbackEl && !fallbackEl.querySelector(DIRECT_TAG_SELECTOR)) {
      el = fallbackEl;
    }
  }
  if (!el) return null;

  const rawText = String(el.innerText || el.textContent || '')
    .trim()
    .replace(/\s+/g, ' ');
  const key = normalizeTagKey(rawText);
  if (!key) return null;

  return { key, label: rawText };
}

function showToast(message, isError = false) {
  const existing = document.getElementById('ttb-toast');
  if (existing) existing.remove();
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  const toast = document.createElement('div');
  toast.id = 'ttb-toast';
  toast.textContent = message;
  toast.style.cssText = [
    'position: fixed',
    'bottom: 20px',
    'right: 20px',
    'z-index: 2147483647',
    `background: ${isError ? '#4d1f24' : '#1f1f23'}`,
    `color: ${isError ? '#ffb3b3' : '#efeff1'}`,
    `border: 1px solid ${isError ? '#e03131' : '#9147ff'}`,
    'border-radius: 8px',
    'padding: 10px 14px',
    'font-family: system-ui, sans-serif',
    'font-size: 13px',
    'font-weight: 500',
    'box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45)',
    'pointer-events: none'
  ].join(';');

  (document.body || document.documentElement).appendChild(toast);
  toastTimer = setTimeout(() => {
    toast.remove();
    toastTimer = null;
  }, 2600);
}

async function applyTagRuleFromContext(rawTag, mode) {
  const cleanMode = normalizeMode(mode);
  const label = String(rawTag?.label || rawTag || '').trim().replace(/\s+/g, ' ');
  const key = normalizeTagKey(rawTag?.key || label);

  if (!key) {
    showToast(t('toast.tagNotFound'), true);
    return;
  }

  const res = await txCall('setTagMode', { key, label, mode: cleanMode });
  if (!res.ok) {
    showToast(t('toast.tagSaveFailed'), true);
    return;
  }
  const stats = res.result;

  tagMap = stats;
  filterStreams();

  const actionLabel = cleanMode === 'ban' ? t('toast.tagActionBan') : t('toast.tagActionIgnore');
  showToast(t('toast.tagSaved', { label: stats[key].label, action: actionLabel }));
}

async function applyChannelBanFromContext(rawChannel) {
  const display = String(rawChannel || '').trim();
  const key = normalizeChannel(display);

  if (!key) {
    showToast(t('toast.channelNotFound'), true);
    return;
  }

  const res = await txCall('banChannel', { display });
  if (!res.ok) {
    showToast(t('toast.channelSaveFailed'), true);
    return;
  }
  const alreadyBanned = res.result?.alreadyBanned === true;
  bannedChannels.add(key);
  seenSessionBlocks.add(`ban::${key}`);
  filterStreams();

  showToast(
    alreadyBanned
      ? t('toast.channelAlreadyBanned', { channel: display })
      : t('toast.channelBanned', { channel: display })
  );
}

function getCardContainer(card) {
  return (
    card.closest('.tw-tower > div') ||
    card.closest('[data-target="directory-container"] > div') ||
    card
  );
}

// Режим налагодження: ставимо true, щоб бачити в консолі, на якому кроці зупинився авто-клік.
const TTB_DEBUG = false;
function debugLog(...args) {
  if (TTB_DEBUG) console.debug('[TwitchTagBlocker]', ...args);
}

// Кнопка «⋮» не залежить від мови: це кнопка з aria-expanded у блоці feedback-card.
function findMoreButton(card) {
  return (
    card.querySelector('.feedback-card button[aria-expanded]') ||
    card.querySelector('.feedback-card button') ||
    null
  );
}
let notInterestedQueue = Promise.resolve();
// Скільки карток уже чекають у черзі. Понад ліміт не ставимо: інакше після «увімкнення» відкриються сотні меню.
let notInterestedPending = 0;
const NOT_INTERESTED_MAX_PENDING = 40;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isRecommendationPage() {
  return !isCategoryPage() &&
    (location.pathname === '/' || location.pathname.startsWith('/directory'));
}

function isCategoryPage() {
  return location.pathname.startsWith('/directory/category/');
}

let categoryNoticePath = location.pathname;
let categoryNoticeDismissedPath = null;
let categoryNoticeElement = null;

function syncCategoryNotice() {
  const path = location.pathname;
  if (path !== categoryNoticePath) {
    const wasCategoryPage = categoryNoticePath.startsWith('/directory/category/');
    categoryNoticePath = path;
    categoryNoticeDismissedPath = null;
    categoryNoticeElement?.remove();
    categoryNoticeElement = null;
    if (wasCategoryPage && !isCategoryPage() && isRecommendationPage() && autoNotInterestedEnabled) {
      catchUpNotInterested();
    }
  }

  if (!isCategoryPage()) {
    categoryNoticeElement?.remove();
    categoryNoticeElement = null;
    return;
  }
  if (categoryNoticeDismissedPath === path) return;

  const host = document.body || document.documentElement;
  if (!host) return;
  if (!categoryNoticeElement?.isConnected) {
    const notice = document.createElement('div');
    notice.dataset.ttbCategoryNotice = '1';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    Object.assign(notice.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '2147483647',
      boxSizing: 'border-box',
      width: 'min(420px, calc(100vw - 32px))',
      padding: '16px 46px 16px 16px',
      border: '1px solid #9147ff',
      borderRadius: '10px',
      color: '#efeff1',
      background: '#1f1f23',
      boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
      font: '14px/1.5 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
    });

    const message = document.createElement('div');
    message.dataset.ttbCategoryNoticeMessage = '1';
    notice.appendChild(message);
    notice.addEventListener('click', (event) => event.stopPropagation());

    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    Object.assign(close.style, {
      position: 'absolute',
      top: '8px',
      right: '8px',
      width: '30px',
      height: '30px',
      padding: '0',
      border: '0',
      borderRadius: '4px',
      color: '#efeff1',
      background: 'transparent',
      cursor: 'pointer',
      font: '24px/1 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
    });
    close.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      categoryNoticeDismissedPath = location.pathname;
      notice.remove();
      categoryNoticeElement = null;
    });
    notice.appendChild(close);
    host.appendChild(notice);
    categoryNoticeElement = notice;
  }

  const message = categoryNoticeElement.querySelector('[data-ttb-category-notice-message]');
  const messageText = t('content.categoryPageNotice');
  if (message.textContent !== messageText) message.textContent = messageText;
  const close = categoryNoticeElement.querySelector('button');
  const closeText = t('content.closeNotice');
  close.setAttribute('aria-label', closeText);
  close.title = closeText;
}

// Пункт меню «Поскаржитись» має стабільний data-a-target, незалежно від мови.
function findReportButtons() {
  return [...document.querySelectorAll('[data-a-target="report-button-report-button"]')];
}

// «Нецікаво» — перша кнопка того самого меню, що й «Поскаржитись», розташована перед роздільником.
// Порядок пунктів не залежить від мови інтерфейсу.
function findNotInterestedInOpenMenu() {
  const reports = findReportButtons();
  if (reports.length !== 1) return null;
  const report = reports[0];

  let root = report.parentElement;
  while (root && !(root.querySelector('[role="separator"]') && root.querySelectorAll('button').length > 1)) {
    root = root.parentElement;
  }
  if (!root) return null;

  const separator = root.querySelector('[role="separator"]');
  const first = [...root.querySelectorAll('button')].find((b) => b !== report && !report.contains(b));
  if (!first || !(first.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
  return first;
}

// Найближчий контейнер із власним прокручуванням (якщо сторінка прокручується не через window).
function getScrollParent(el) {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}

function captureScrollPosition(el) {
  const scrollParent = getScrollParent(el);
  return {
    href: location.href,
    x: window.scrollX,
    y: window.scrollY,
    scrollParent,
    scrollTop: scrollParent?.scrollTop || 0
  };
}

function restoreScrollPosition(saved, since) {
  if (location.href !== saved.href || lastUserScrollAt > since) return;
  if (window.scrollX !== saved.x || window.scrollY !== saved.y) {
    const rootScroller = document.scrollingElement;
    if (rootScroller) {
      rootScroller.scrollLeft = saved.x;
      rootScroller.scrollTop = saved.y;
    } else {
      window.scrollTo(saved.x, saved.y);
    }
  }
  if (saved.scrollParent?.isConnected && saved.scrollParent.scrollTop !== saved.scrollTop) {
    saved.scrollParent.scrollTop = saved.scrollTop;
  }
}

function keepScrollPosition(saved, since, duration = 1500) {
  const deadline = performance.now() + duration;
  const restoreWhileIdle = () => {
    if (location.href !== saved.href || lastUserScrollAt > since) return;
    restoreScrollPosition(saved, since);
    if (performance.now() < deadline) requestAnimationFrame(restoreWhileIdle);
  };
  requestAnimationFrame(restoreWhileIdle);
}

async function markNotInterested(card) {
  if (!autoNotInterestedEnabled || !card.isConnected || !card.dataset.tagBlockedKey) return;
  if (!isRecommendationPage()) {
    delete card.dataset.ttbNotInterested;
    return;
  }

  const action = card.dataset.tagBlockedAction;
  if (!autoNotInterestedFor[action]) {
    // Цей тип блоку не вибрано: знімаємо позначку, щоб картку можна було обробити пізніше.
    delete card.dataset.ttbNotInterested;
    return;
  }

  const trigger = findMoreButton(card);
  if (!trigger) {
    debugLog('Кнопку «⋮» не знайдено на картці');
    return;
  }
  // Якщо вже відкрито чуже меню, не чіпаємо його: не знаємо, чия це картка.
  if (findReportButtons().length) return;
  if (performance.now() - lastUserScrollAt < 500) return 'interrupted';

  const savedScroll = captureScrollPosition(card);
  const since = performance.now();
  let interrupted = false;
  keepScrollPosition(savedScroll, since);
  trigger.click();
  restoreScrollPosition(savedScroll, since);

  for (let i = 0; i < 10; i++) {
    await sleep(150);
    if (location.href !== savedScroll.href) {
      interrupted = true;
      break;
    }
    // Користувач сам щось робить: не втручаємось, а картку спробуємо пізніше.
    if (lastUserScrollAt > since) {
      interrupted = true;
      break;
    }
    // Наше меню не відкрилося: нічого натискати.
    if (trigger.getAttribute('aria-expanded') !== 'true') {
      debugLog('Меню «⋮» не відкрилося');
      break;
    }
    // Відкрите має бути рівно одне меню. Якщо їх кілька, не знаємо, яке наше.
    if (findReportButtons().length > 1) {
      debugLog('Відкрито кілька меню, пропускаємо');
      break;
    }
    const item = findNotInterestedInOpenMenu();
    if (item) {
      item.click();
      restoreScrollPosition(savedScroll, since);
      return 'done';
    }
  }
  debugLog('Пункт «Нецікаво» не знайдено в меню');

  // Наше меню лишилося відкритим: закриваємо його тим самим кліком по кнопці.
  if (location.href === savedScroll.href && trigger.isConnected && trigger.getAttribute('aria-expanded') === 'true') {
    trigger.click();
    restoreScrollPosition(savedScroll, since);
  }
  return interrupted ? 'interrupted' : 'skipped';
}

// Час останнього скролу користувачем: тоді ми не втручаємось у позицію.
let lastUserScrollAt = 0;
['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((ev) =>
  window.addEventListener(ev, () => { lastUserScrollAt = performance.now(); }, { passive: true })
);

// Черга по одній картці за раз, щоб не клікати меню паралельно.
let notInterestedReady = false;
const deferredCards = [];

function enqueueNotInterested(card) {
  notInterestedPending += 1;
  notInterestedQueue = notInterestedQueue
    .then(() => markNotInterested(card))
    .then((result) => {
      // Якщо користувач заважав, спробуємо картку ще кілька разів, коли він перестане взаємодіяти.
      const tries = Number(card.dataset.ttbNiTries) || 0;
      if (result === 'interrupted' && tries < 3) {
        card.dataset.ttbNiTries = String(tries + 1);
        delete card.dataset.ttbNotInterested;
        setTimeout(() => queueNotInterested(card), 2500);
      }
    })
    .catch(() => {})
    .then(() => {
      notInterestedPending -= 1;
      return sleep(1200);
    });
}

function queueNotInterested(card) {
  if (!autoNotInterestedEnabled || !isRecommendationPage()) return;
  if (card.dataset.ttbNotInterested) return;
  card.dataset.ttbNotInterested = '1';
  if (!notInterestedReady) {
    // Поки сторінка вантажиться, Twitch ще не підвантажив рекомендації: чекаємо.
    deferredCards.push(card);
    return;
  }
  if (notInterestedPending >= NOT_INTERESTED_MAX_PENDING) {
    debugLog('Черга «Нецікаво» заповнена, картку пропущено');
    delete card.dataset.ttbNotInterested;
    return;
  }
  enqueueNotInterested(card);
}

// Коли перемикач увімкнули, картки, які вже приховано раніше, теж треба обробити:
// інакше вони так і лишаться порожніми слотами, бо Twitch їх не замінить.
function catchUpNotInterested() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    if (card && card.isConnected && card.dataset.tagBlockedKey) queueNotInterested(card);
  });
}

// Старт черги після повного завантаження сторінки і невеликої паузи, щоб Twitch встиг стабілізуватися.
function waitForPageReady() {
  const start = () =>
    setTimeout(() => {
      notInterestedReady = true;
      for (const card of deferredCards.splice(0)) enqueueNotInterested(card);
    }, 3000);

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

function hideCard(card) {
  const gridItem = getCardContainer(card);
  if (gridItem && gridItem.dataset.ttbHidden !== '1') {
    // Не прибираємо елемент з верстки (display: none), інакше решта карток
    // розтягується на звільнене місце. Ховаємо visibility на місці: висота карток не змінюється.
    gridItem.dataset.ttbHidden = '1';
    // Запам'ятовуємо, що саме приховано: Twitch може перевикористати цей вузол для іншого стріму.
    gridItem._ttbCard = card;
    gridItem._ttbChannel = normalizeChannel(extractChannelName(card));
    gridItem.style.visibility = 'hidden';
    gridItem.style.pointerEvents = 'none';
    queueNotInterested(card);
  }
  updateHiddenCard(gridItem, card);
}

function showCard(card) {
  const gridItem = getCardContainer(card);
  if (gridItem && gridItem.dataset.ttbHidden === '1') {
    removeHiddenNotice(gridItem);
    delete gridItem.dataset.ttbHidden;
    gridItem.style.order = '';
    gridItem.style.visibility = '';
    gridItem.style.pointerEvents = '';
    gridItem._ttbCard = null;
    gridItem._ttbChannel = null;
  }
  restoredCards.delete(card);
  delete card.dataset.tagBlockedKey;
  delete card.dataset.tagBlockedAction;
  delete card.dataset.tagBlockedSource;
}

function isRestoredCard(card, channel = normalizeChannel(extractChannelName(card))) {
  if (!restoredCards.has(card)) return false;
  if (restoredCards.get(card) === channel) return true;
  restoredCards.delete(card);
  delete card.dataset.tagBlockedKey;
  delete card.dataset.tagBlockedAction;
  delete card.dataset.tagBlockedSource;
  delete card.dataset.ttbNotInterested;
  return false;
}

function shouldShowHiddenNotice(card) {
  return (isRecommendationPage() || isCategoryPage()) && Boolean(card.dataset.tagBlockedKey);
}

function removeHiddenNotice(wrapper) {
  if (!wrapper) return;
  wrapper._ttbNotice?.remove();
  wrapper._ttbNotice = null;
  if (wrapper._ttbOriginalPosition !== undefined) {
    wrapper.style.position = wrapper._ttbOriginalPosition;
    wrapper._ttbOriginalPosition = undefined;
  }
  const card = wrapper._ttbCard;
  if (card) {
    if (wrapper._ttbOriginalCardVisibility !== undefined) {
      card.style.visibility = wrapper._ttbOriginalCardVisibility;
      wrapper._ttbOriginalCardVisibility = undefined;
    }
    if (wrapper._ttbOriginalCardPointerEvents !== undefined) {
      card.style.pointerEvents = wrapper._ttbOriginalCardPointerEvents;
      wrapper._ttbOriginalCardPointerEvents = undefined;
    }
  }
}

function createHiddenNotice(wrapper, card) {
  const notice = document.createElement('div');
  notice.dataset.ttbNotice = '1';
  Object.assign(notice.style, {
    position: 'absolute',
    inset: '0',
    zIndex: '1',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    padding: '16px',
    overflow: 'auto',
    color: '#efeff1',
    background: '#18181b',
    border: '1px solid #53535f',
    borderRadius: '4px',
    textAlign: 'center',
    font: '14px/1.4 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif',
    visibility: 'visible',
    pointerEvents: 'auto'
  });

  const message = document.createElement('div');
  message.dataset.ttbNoticeMessage = '1';
  notice.appendChild(message);

  const help = document.createElement('button');
  help.type = 'button';
  help.textContent = '?';
  help.setAttribute('aria-label', t('content.hiddenNoticeHelp'));
  help.title = t('content.hiddenNoticeHelp');
  Object.assign(help.style, {
    position: 'absolute',
    top: '8px',
    right: '8px',
    width: '24px',
    height: '24px',
    padding: '0',
    border: '1px solid #adadb8',
    borderRadius: '50%',
    color: '#efeff1',
    background: '#26262c',
    cursor: 'help',
    font: 'bold 14px/1 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
  });
  help.addEventListener('click', (event) => event.stopPropagation());
  notice.appendChild(help);

  const restore = document.createElement('button');
  restore.type = 'button';
  restore.dataset.ttbRestore = '1';
  Object.assign(restore.style, {
    padding: '7px 12px',
    border: '1px solid #9147ff',
    borderRadius: '4px',
    color: '#fff',
    background: '#772ce8',
    cursor: 'pointer',
    font: '600 13px Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
  });
  restore.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    restoredCards.set(card, normalizeChannel(extractChannelName(card)));
    removeHiddenNotice(wrapper);
    delete wrapper.dataset.ttbHidden;
    wrapper.style.order = '';
    wrapper.style.visibility = '';
    wrapper.style.pointerEvents = '';
    wrapper._ttbCard = null;
    wrapper._ttbChannel = null;
  });
  notice.appendChild(restore);

  wrapper._ttbOriginalPosition = wrapper.style.position;
  if (getComputedStyle(wrapper).position === 'static') wrapper.style.position = 'relative';
  if (wrapper !== card) {
    wrapper._ttbOriginalCardVisibility = card.style.visibility;
    wrapper._ttbOriginalCardPointerEvents = card.style.pointerEvents;
    card.style.visibility = 'hidden';
    card.style.pointerEvents = 'none';
  }
  wrapper.style.visibility = '';
  wrapper.style.pointerEvents = '';
  wrapper.appendChild(notice);
  wrapper._ttbNotice = notice;
}

function updateHiddenCard(wrapper, card) {
  if (!wrapper || wrapper.dataset.ttbHidden !== '1') return;
  if (!shouldShowHiddenNotice(card)) {
    removeHiddenNotice(wrapper);
    wrapper.style.visibility = 'hidden';
    wrapper.style.pointerEvents = 'none';
    return;
  }

  if (!wrapper._ttbNotice) createHiddenNotice(wrapper, card);
  const channel = extractChannelName(card) || t('content.unknownChannel');
  const isChannelBan = card.dataset.tagBlockedKey === '__banned_channel__';
  const message = isChannelBan
    ? t('content.hiddenChannelBanMessage', { channel })
    : card.dataset.tagBlockedSource === 'category'
      ? t('content.hiddenCategoryMessage', {
          channel,
          category: categoryMap[card.dataset.tagBlockedKey]?.label || card.dataset.tagBlockedKey
        })
    : t('content.hiddenNoticeMessage', {
        channel,
        tag: tagMap[card.dataset.tagBlockedKey]?.label || card.dataset.tagBlockedKey
      });
  wrapper._ttbNotice.querySelector('[data-ttb-notice-message]').textContent = message;
  const restore = wrapper._ttbNotice.querySelector('[data-ttb-restore]');
  restore.textContent = t('content.restoreStream');
  const action = card.dataset.tagBlockedAction;
  const isAutoClickEnabled =
    isRecommendationPage() && autoNotInterestedEnabled && autoNotInterestedFor[action];
  const help = wrapper._ttbNotice.querySelector('button[aria-label]');
  const helpText = isCategoryPage()
    ? t('content.categoryPageNotice')
    : t(isAutoClickEnabled ? 'content.hiddenNoticeHelpActive' : 'content.hiddenNoticeHelp');
  help.setAttribute('aria-label', helpText);
  help.title = helpText;
}

function refreshHiddenNotices() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    if (!card?.isConnected || !card.dataset.tagBlockedKey) return;
    updateHiddenCard(wrapper, card);
  });
}

function unhideWrapper(wrapper) {
  removeHiddenNotice(wrapper);
  delete wrapper.dataset.ttbHidden;
  wrapper.style.order = '';
  wrapper.style.visibility = '';
  wrapper.style.pointerEvents = '';
  if (wrapper._ttbCard) {
    delete wrapper._ttbCard.dataset.tagBlockedKey;
    delete wrapper._ttbCard.dataset.tagBlockedAction;
    delete wrapper._ttbCard.dataset.tagBlockedSource;
    delete wrapper._ttbCard.dataset.ttbNotInterested;
  }
  wrapper._ttbCard = null;
  wrapper._ttbChannel = null;
}

// Звіряє приховані контейнери з тим, що зараз у DOM. Якщо картка замінена або канал змінився,
// контейнер показується, а старі мітки знімаються. Фільтр далі перевіряє нову картку заново.
function syncHiddenWrappers() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    const stillSameCard = card && card.isConnected && wrapper.contains(card);
    const currentChannel = stillSameCard ? normalizeChannel(extractChannelName(card)) : '';
    const channelChanged = currentChannel && currentChannel !== wrapper._ttbChannel;

    if (stillSameCard && !channelChanged) return;

    if (card) {
      delete card.dataset.tagBlockedKey;
      delete card.dataset.tagBlockedAction;
      delete card.dataset.tagBlockedSource;
      delete card.dataset.ttbNotInterested;
    }
    unhideWrapper(wrapper);
  });
}

function reconcileHiddenCards() {
  document.querySelectorAll('[data-tag-blocked-key]').forEach((card) => {
    if (isRestoredCard(card)) return;
    const blockedKey = card.dataset.tagBlockedKey;
    const blockedSource = card.dataset.tagBlockedSource;
    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);

    if (blockedSource === 'category') {
      const matchingCategory = findMatchingCategoryKey(card);
      if (
        matchingCategory &&
        matchingCategory === blockedKey &&
        normalizeMode(categoryMap[matchingCategory]?.mode) === normalizeMode(card.dataset.tagBlockedAction)
      ) {
        return;
      }
      showCard(card);
      return;
    }

    if (cleanChannel && bannedChannels.has(cleanChannel)) return;

    if (blockedKey === '__banned_channel__') {
      showCard(card);
      return;
    }

    if (blockedKey && blockedKey !== '__banned_channel__' && tagMap[blockedKey]) {
      return;
    }

    const cardTags = extractTagTexts(card);
    if (findMatchingTagKey(cardTags)) return;

    showCard(card);
  });
}

// Черга автоматичних сповіщень: показуємо по одному з паузою, щоб не засмічувати екран.
const AUTO_TOAST_INTERVAL_MS = 2500;
const AUTO_TOAST_LIFETIME_MS = 4000;
const AUTO_TOAST_MAX_VISIBLE = 3;
const AUTO_TOAST_MAX_QUEUE = 10;
const autoToastQueue = [];
let autoToastOverflow = 0;
let autoToastTicker = null;

function showStackedToast(message) {
  let stack = document.getElementById('ttb-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'ttb-toast-stack';
    stack.style.cssText = [
      'position: fixed',
      'bottom: 20px',
      'right: 20px',
      'z-index: 2147483647',
      'display: flex',
      'flex-direction: column',
      'align-items: flex-end',
      'gap: 8px',
      'pointer-events: none'
    ].join(';');
    (document.body || document.documentElement).appendChild(stack);
  }

  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = [
    'background: #1f1f23',
    'color: #efeff1',
    'border: 1px solid #9147ff',
    'border-radius: 8px',
    'padding: 10px 14px',
    'font-family: system-ui, sans-serif',
    'font-size: 13px',
    'font-weight: 500',
    'max-width: 360px',
    'box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45)',
    'transition: opacity 0.4s'
  ].join(';');
  stack.appendChild(el);

  while (stack.children.length > AUTO_TOAST_MAX_VISIBLE) stack.firstElementChild.remove();

  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 400);
  }, AUTO_TOAST_LIFETIME_MS);
}

function tickAutoToasts() {
  if (autoToastQueue.length) {
    const item = autoToastQueue.shift();
    showStackedToast(item.count > 1 ? `${item.text} ×${item.count}` : item.text);
  } else if (autoToastOverflow > 0) {
    showStackedToast(t('toast.autoMore', { count: autoToastOverflow }));
    autoToastOverflow = 0;
  } else {
    clearInterval(autoToastTicker);
    autoToastTicker = null;
  }
}

function notifyAutoBlock(type, tagKey, message) {
  if (!shouldNotify(type, tagKey)) return;
  const last = autoToastQueue[autoToastQueue.length - 1];
  if (last && last.text === message) {
    last.count += 1;
    return;
  }
  if (autoToastQueue.length >= AUTO_TOAST_MAX_QUEUE) {
    autoToastOverflow += 1;
    return;
  }
  autoToastQueue.push({ text: message, count: 1 });
  if (!autoToastTicker) {
    tickAutoToasts();
    autoToastTicker = setInterval(tickAutoToasts, AUTO_TOAST_INTERVAL_MS);
  }
}

function applyIgnoreAction(card, channel, matchedKey) {
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ignore';
  hideCard(card);

  pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
  pendingLogs.push({
    channel: channel || 'невідомий канал',
    tag: matchedKey,
    action: 'ignore',
    blockedAt: Date.now()
  });
  notifyAutoBlock(
    'ignore',
    matchedKey,
    t('toast.autoIgnored', {
      channel: channel || 'невідомий канал',
      tag: tagMap[matchedKey]?.label || matchedKey
    })
  );
}

function applyLocalBanAction(card, channel, matchedKey) {
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ban';
  delete card.dataset.tagBlockedSource;
  hideCard(card);

  const cleanChannel = normalizeChannel(channel);
  if (!cleanChannel) {
    pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
    return;
  }

  const sessionKey = `ban::${cleanChannel}`;

  if (!bannedChannels.has(cleanChannel) && !pendingBans.has(cleanChannel)) {
    pendingBans.add(cleanChannel);
    bannedChannels.add(cleanChannel);
    pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
  }

  if (!seenSessionBlocks.has(sessionKey)) {
    seenSessionBlocks.add(sessionKey);
    pendingLogs.push({
      channel,
      tag: matchedKey,
      action: 'ban',
      blockedAt: Date.now()
    });
    notifyAutoBlock(
      'ban',
      matchedKey,
      t('toast.autoBanned', {
        channel: channel || 'невідомий канал',
        tag: tagMap[matchedKey]?.label || matchedKey
      })
    );
  }
}

function applyCategoryRuleAction(card, channel, categoryKey) {
  const rule = categoryMap[categoryKey];
  const mode = normalizeMode(rule?.mode);
  card.dataset.tagBlockedKey = categoryKey;
  card.dataset.tagBlockedAction = mode;
  card.dataset.tagBlockedSource = 'category';
  hideCard(card);

  const displayCategory = rule?.label || categoryKey;
  const cleanChannel = normalizeChannel(channel);
  if (mode === 'ban') {
    if (!cleanChannel) return;
    const sessionKey = `ban::${cleanChannel}`;
    if (!bannedChannels.has(cleanChannel) && !pendingBans.has(cleanChannel)) {
      pendingBans.add(cleanChannel);
      bannedChannels.add(cleanChannel);
    }
    if (!seenSessionBlocks.has(sessionKey)) {
      seenSessionBlocks.add(sessionKey);
      pendingLogs.push({
        channel,
        tag: categoryKey,
        action: 'ban',
        blockedAt: Date.now(),
        source: 'category'
      });
      notifyAutoBlock(
        'ban',
        categoryKey,
        t('toast.autoBannedCategory', { channel, category: displayCategory })
      );
    }
  } else {
    pendingLogs.push({
      channel: channel || t('content.unknownChannel'),
      tag: categoryKey,
      action: 'ignore',
      blockedAt: Date.now(),
      source: 'category'
    });
    notifyAutoBlock(
      'ignore',
      categoryKey,
      t('toast.autoIgnoredCategory', {
        channel: channel || t('content.unknownChannel'),
        category: displayCategory
      })
    );
  }
  scheduleFlush();
}

function filterStreams() {
  syncCategoryNotice();
  syncHiddenWrappers();
  const keys = Object.keys(tagMap);
  const categoryKeys = Object.keys(categoryMap);
  if (keys.length === 0 && categoryKeys.length === 0 && bannedChannels.size === 0) return;

  const cards = findStreamCards();
  let newlyHidden = 0;

  for (const card of cards) {
    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);
    if (isRestoredCard(card, cleanChannel) || card.dataset.tagBlockedKey) continue;
    const matchedCategory = findMatchingCategoryKey(card);

    if (cleanChannel && bannedChannels.has(cleanChannel)) {
      if (matchedCategory && normalizeMode(categoryMap[matchedCategory]?.mode) === 'ban') {
        applyCategoryRuleAction(card, channel, matchedCategory);
        newlyHidden += 1;
        continue;
      }
      card.dataset.tagBlockedKey = '__banned_channel__';
      card.dataset.tagBlockedAction = 'ban';
      hideCard(card);
      newlyHidden += 1;
      const sessionKey = `ban::${cleanChannel}`;
      if (!seenSessionBlocks.has(sessionKey)) {
        seenSessionBlocks.add(sessionKey);
        notifyAutoBlock('bannedChannel', null, t('toast.autoBannedChannel', { channel }));
      }
      continue;
    }

    const matchedKey = findMatchingTagKey(extractTagTexts(card));
    const categoryMode = normalizeMode(categoryMap[matchedCategory]?.mode);
    const tagMode = normalizeMode(tagMap[matchedKey]?.mode);
    if (matchedCategory && categoryMode === 'ban') {
      applyCategoryRuleAction(card, channel, matchedCategory);
      newlyHidden += 1;
      continue;
    }
    if (matchedKey && tagMode === 'ban') {
      applyLocalBanAction(card, channel, matchedKey);
    } else if (matchedCategory) {
      applyCategoryRuleAction(card, channel, matchedCategory);
    } else if (matchedKey) {
      applyIgnoreAction(card, channel, matchedKey);
    } else {
      continue;
    }

    newlyHidden += 1;
    scheduleFlush();
  }

}

async function loadInitial() {
  currentLang = await i18n.loadLang(localArea);
  const { stats, bans, categories } = await readStorageLocal();
  tagMap = stats;
  bannedChannels = bans;
  categoryMap = categories;
  for (const channel of bannedChannels) seenSessionBlocks.add(`ban::${channel}`);
  const notifyRes = await areaGet(localArea, ['notifySettings']);
  notifySettings = normalizeNotifySettings(notifyRes?.notifySettings);
  const autoRes = await areaGet(localArea, ['autoNotInterested']);
  autoNotInterestedEnabled = autoRes?.autoNotInterested === true;
  const autoTargetsRes = await areaGet(localArea, ['autoNotInterestedFor']);
  autoNotInterestedFor = normalizeAutoNotTargets(autoTargetsRes?.autoNotInterestedFor);
  const partialRes = await areaGet(localArea, ['partialTags']);
  partialTagSet = new Set(
    Array.isArray(partialRes?.partialTags) ? partialRes.partialTags.map(normalizeTagKey).filter(Boolean) : []
  );
  filterStreams();
}

loadInitial();
waitForPageReady();

document.addEventListener(
  'contextmenu',
  (event) => {
    lastContextTag = extractTagFromTarget(event.target);
    lastContextChannel = extractChannelFromTarget(event.target);

    if (!lastContextTag) {
      const selected = String(window.getSelection?.()?.toString() || '')
        .trim()
        .replace(/\s+/g, ' ');
      const key = normalizeTagKey(selected);
      if (key) {
        lastContextTag = { key, label: selected };
      }
    }
  },
  true
);

extApi?.runtime?.onMessage?.addListener((message) => {
  if (message?.type === 'TTB_CONTEXT_TAG_ACTION') {
    let targetTag = lastContextTag;
    if (!targetTag && message.selectionText) {
      const selected = String(message.selectionText).trim().replace(/\s+/g, ' ');
      const key = normalizeTagKey(selected);
      if (key) {
        targetTag = { key, label: selected };
      }
    }

    applyTagRuleFromContext(targetTag, message.action);
    return;
  }

  if (message?.type === 'TTB_CONTEXT_BAN_CHANNEL') {
    const channel =
      lastContextChannel ||
      extractChannelFromHref(message.linkUrl) ||
      String(message.selectionText || '').trim().replace(/^@/, '') ||
      extractChannelFromHref(location.href);

    applyChannelBanFromContext(channel);
  }
});

function scheduleFilter() {
  if (filterTimer) return;
  filterTimer = setTimeout(() => {
    filterTimer = null;
    filterStreams();
  }, 180);
}

const observer = new MutationObserver(() => {
  syncCategoryNotice();
  scheduleFilter();
});
window.addEventListener('popstate', syncCategoryNotice);
if (document.body) {
  observer.observe(document.body, { childList: true, subtree: true });
}

extApi?.storage?.onChanged?.addListener(async (changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    currentLang = i18n.normalizeLang(changes[i18n.STORAGE_KEY].newValue) || i18n.detectDefaultLang();
    refreshHiddenNotices();
    syncCategoryNotice();
  }
  if (changes.notifySettings) {
    notifySettings = normalizeNotifySettings(changes.notifySettings.newValue);
  }
  if (changes.autoNotInterested) {
    autoNotInterestedEnabled = changes.autoNotInterested.newValue === true;
    refreshHiddenNotices();
    if (autoNotInterestedEnabled) catchUpNotInterested();
  }
  if (changes.autoNotInterestedFor) {
    autoNotInterestedFor = normalizeAutoNotTargets(changes.autoNotInterestedFor.newValue);
    refreshHiddenNotices();
    if (autoNotInterestedEnabled) catchUpNotInterested();
  }
  if (changes.partialTags) {
    partialTagSet = new Set(
      Array.isArray(changes.partialTags.newValue) ? changes.partialTags.newValue.map(normalizeTagKey).filter(Boolean) : []
    );
    refreshAfterPartialChange();
  }
  if (changes.blockedCategories) {
    categoryMap = normalizeCategoryMap(changes.blockedCategories.newValue);
    reconcileHiddenCards();
    filterStreams();
  }
  if (!changes.blockedTagStats && !changes.bannedChannels && !changes.blockedTags) return;
  const { stats, bans, categories } = await readStorageLocal();

  for (const ch of [...pendingBans]) {
    if (!bans.has(ch)) pendingBans.delete(ch);
  }
  for (const key of [...seenSessionBlocks]) {
    if (key.startsWith('ban::')) {
      const ch = key.slice(5);
      if (!bans.has(ch)) seenSessionBlocks.delete(key);
    }
  }
  for (const tagKey of Object.keys(pendingIncrements)) {
    if (!stats[tagKey]) delete pendingIncrements[tagKey];
  }

  tagMap = stats;
  bannedChannels = bans;
  categoryMap = categories;
  refreshHiddenNotices();
  reconcileHiddenCards();
  filterStreams();
});
