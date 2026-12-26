const extApi = globalThis.browser ?? globalThis.chrome;
const localArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

let currentLang = i18n.detectDefaultLang();
const t = (key, vars) => i18n.t(currentLang, key, vars);

let tagMap = {};
let bannedChannels = new Set();

const DEFAULT_NOTIFY_SETTINGS = { enabled: true, ignore: true, ban: true, bannedChannel: true, mutedTags: [] };
let notifySettings = { ...DEFAULT_NOTIFY_SETTINGS };
let autoNotInterestedEnabled = false;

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
  const keys = ['blockedTagStats', 'blockedTags', 'blockedLogs', 'bannedChannels'];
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

  return { stats, logs, bans };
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
  const link =
    card.querySelector('a[data-a-target="preview-card-channel-link"]') ||
    card.querySelector('a[data-test-selector="sad-card-channel"]') ||
    card.querySelector('a[href^="/"]');

  const href = link?.getAttribute('href') || '';
  const slug = href.replace(/^\/+/, '').split('/')[0]?.trim();
  if (slug && !RESERVED_TWITCH_PATHS.has(slug.toLowerCase())) {
    return slug;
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
      const { stats: currentStats, logs: currentLogs, bans: currentBans } =
        await readStorageLocal();

      for (const [key, addCount] of Object.entries(increments)) {
        const entry = currentStats[key];
        if (!entry) continue;
        currentStats[key] = {
          label: entry.label || key,
          count: (Number(entry.count) || 0) + addCount,
          mode: normalizeMode(entry.mode)
        };
      }

      for (const ch of newBans) {
        const clean = normalizeChannel(ch);
        if (clean) currentBans.add(clean);
      }

      const combinedLogs = [...newLogs.reverse(), ...currentLogs];
      const banLogs = dedupeBanLogs(combinedLogs);
      const ignoreLogs = combinedLogs
        .filter((entry) => entry?.action !== 'ban')
        .slice(0, 200);

      const nextLogs = [...banLogs, ...ignoreLogs];
      const payload = {
        blockedTagStats: currentStats,
        blockedTags: Object.keys(currentStats),
        blockedLogs: nextLogs,
        bannedChannels: [...currentBans]
      };

      const saved = await areaSet(localArea, payload);
      if (!saved) {
        for (const [key, addCount] of Object.entries(increments)) {
          pendingIncrements[key] = (pendingIncrements[key] || 0) + addCount;
        }
        pendingLogs.push(...newLogs.reverse());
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
  'a[href*="/directory/all/tags/"]',
  'a[href*="/directory/category/"]'
];

const DIRECT_TAG_SELECTOR =
  'button.tw-tag, a.tw-tag, a[href*="/directory/all/tags/"], a[href*="/directory/category/"]';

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

  const { stats } = await readStorageLocal();
  const prev = stats[key];
  stats[key] = {
    label: prev?.label || label || key,
    count: Number(prev?.count) || 0,
    mode: cleanMode
  };

  const saved = await areaSet(localArea, {
    blockedTagStats: stats,
    blockedTags: Object.keys(stats)
  });

  if (!saved) {
    showToast(t('toast.tagSaveFailed'), true);
    return;
  }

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

  const { logs, bans } = await readStorageLocal();
  const alreadyBanned = bans.has(key);
  bans.add(key);

  const combinedLogs = [
    {
      channel: display,
      tag: i18n.MANUAL_REASON_LEGACY,
      action: 'ban',
      blockedAt: Date.now()
    },
    ...logs
  ];
  const banLogs = dedupeBanLogs(combinedLogs);
  const ignoreLogs = combinedLogs.filter((entry) => entry?.action !== 'ban').slice(0, 200);

  const saved = await areaSet(localArea, {
    bannedChannels: [...bans],
    blockedLogs: [...banLogs, ...ignoreLogs]
  });

  if (!saved) {
    showToast(t('toast.channelSaveFailed'), true);
    return;
  }

  bannedChannels = bans;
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

// Кнопка «⋮» на картці рекомендації. За HTML з вашого повідомлення у неї є aria-expanded,
// але немає aria-haspopup, тому попередній селектор нічого не знаходив і клік не спрацьовував.
const MORE_BUTTON_SELECTORS = [
  'button[aria-label="Показати більше параметрів для цього каналу"]',
  'button[aria-label*="параметр"]',
  'button[aria-label*="More options"]',
  'button[aria-expanded][aria-label*="канал"]'
];

function findMoreButton(card) {
  for (const sel of MORE_BUTTON_SELECTORS) {
    const btn = card.querySelector(sel);
    if (btn) return btn;
  }
  return null;
}
const NOT_INTERESTED_LABELS = ['нецікаво', 'не цікаво', 'not interested'];
let notInterestedQueue = Promise.resolve();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isRecommendationPage() {
  return location.pathname === '/' || location.pathname.startsWith('/directory');
}

function findNotInterestedButton() {
  for (const btn of document.querySelectorAll('button')) {
    const label = btn.textContent.trim().toLowerCase();
    if (NOT_INTERESTED_LABELS.includes(label)) return btn;
  }
  return null;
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

async function markNotInterested(card) {
  if (!autoNotInterestedEnabled || !isRecommendationPage() || !card.isConnected || !card.dataset.tagBlockedKey) return;

  const trigger = findMoreButton(card);
  if (!trigger) return;

  // Меню і фокус можуть прокрутити сторінку до себе, тому запам'ятовуємо позицію і повертаємо її.
  const scroller = getScrollParent(card);
  const saved = { x: window.scrollX, y: window.scrollY, top: scroller ? scroller.scrollTop : 0 };
  const restore = () => {
    window.scrollTo(saved.x, saved.y);
    if (scroller) scroller.scrollTop = saved.top;
  };

  try {
    trigger.click();

    for (let i = 0; i < 10; i++) {
      await sleep(150);
      const item = findNotInterestedButton();
      if (item) {
        item.click();
        return;
      }
    }

    // Меню не відкрилося або пункту немає: закриваємо, щоб не лишити його відкритим.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  } finally {
    keepPositionFor(restore, 1000);
  }
}

// Час останнього скролу користувачем: тоді ми не втручаємось у позицію.
let lastUserScrollAt = 0;
['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((ev) =>
  window.addEventListener(ev, () => { lastUserScrollAt = performance.now(); }, { passive: true })
);

// Тримаємо позицію, поки Twitch перемальовує картки після кліку, але не чіпаємо скрол користувача.
function keepPositionFor(restore, ms) {
  const start = performance.now();
  const step = () => {
    if (lastUserScrollAt > start) return;
    restore();
    if (performance.now() - start < ms) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Черга по одній картці за раз, щоб не клікати меню паралельно.
let notInterestedReady = false;
const deferredCards = [];

function enqueueNotInterested(card) {
  notInterestedQueue = notInterestedQueue
    .then(() => markNotInterested(card))
    .catch(() => {})
    .then(() => sleep(500));
}

function queueNotInterested(card) {
  if (!autoNotInterestedEnabled) return;
  if (card.dataset.ttbNotInterested) return;
  card.dataset.ttbNotInterested = '1';
  if (!notInterestedReady) {
    // Поки сторінка вантажиться, Twitch ще не підвантажив рекомендації: чекаємо.
    deferredCards.push(card);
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
}

function showCard(card) {
  const gridItem = getCardContainer(card);
  if (gridItem && gridItem.dataset.ttbHidden === '1') {
    delete gridItem.dataset.ttbHidden;
    gridItem.style.order = '';
    gridItem.style.visibility = '';
    gridItem.style.pointerEvents = '';
  }
  delete card.dataset.tagBlockedKey;
  delete card.dataset.tagBlockedAction;
}

function unhideWrapper(wrapper) {
  delete wrapper.dataset.ttbHidden;
  wrapper.style.order = '';
  wrapper.style.visibility = '';
  wrapper.style.pointerEvents = '';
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
      delete card.dataset.ttbNotInterested;
    }
    unhideWrapper(wrapper);
  });
}

function reconcileHiddenCards() {
  document.querySelectorAll('[data-tag-blocked-key]').forEach((card) => {
    const blockedKey = card.dataset.tagBlockedKey;
    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);

    if (cleanChannel && bannedChannels.has(cleanChannel)) return;

    if (blockedKey && blockedKey !== '__banned_channel__' && tagMap[blockedKey]) {
      return;
    }

    const cardTags = extractTagTexts(card);
    if (cardTags.some((t) => tagMap[t])) return;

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
  hideCard(card);
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ignore';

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
  hideCard(card);
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ban';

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

function filterStreams() {
  syncHiddenWrappers();
  const keys = Object.keys(tagMap);
  if (keys.length === 0 && bannedChannels.size === 0) return;

  const cards = findStreamCards();
  let newlyHidden = 0;

  for (const card of cards) {
    if (card.dataset.tagBlockedKey) continue;

    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);

    if (cleanChannel && bannedChannels.has(cleanChannel)) {
      hideCard(card);
      card.dataset.tagBlockedKey = '__banned_channel__';
      card.dataset.tagBlockedAction = 'ban';
      newlyHidden += 1;
      notifyAutoBlock('bannedChannel', null, t('toast.autoBannedChannel', { channel }));
      continue;
    }

    const cardTags = extractTagTexts(card);
    let matchedKey = null;

    for (const tagText of cardTags) {
      if (tagMap[tagText]) {
        matchedKey = tagText;
        break;
      }
    }

    if (!matchedKey) continue;

    const mode = normalizeMode(tagMap[matchedKey]?.mode);
    if (mode === 'ban') {
      applyLocalBanAction(card, channel, matchedKey);
    } else {
      applyIgnoreAction(card, channel, matchedKey);
    }

    newlyHidden += 1;
    scheduleFlush();
  }

}

async function loadInitial() {
  currentLang = await i18n.loadLang(localArea);
  const { stats, bans } = await readStorageLocal();
  tagMap = stats;
  bannedChannels = bans;
  const notifyRes = await areaGet(localArea, ['notifySettings']);
  notifySettings = normalizeNotifySettings(notifyRes?.notifySettings);
  const autoRes = await areaGet(localArea, ['autoNotInterested']);
  autoNotInterestedEnabled = autoRes?.autoNotInterested === true;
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

const observer = new MutationObserver(() => scheduleFilter());
if (document.body) {
  observer.observe(document.body, { childList: true, subtree: true });
}

extApi?.storage?.onChanged?.addListener(async (changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    currentLang = i18n.normalizeLang(changes[i18n.STORAGE_KEY].newValue) || i18n.detectDefaultLang();
  }
  if (changes.notifySettings) {
    notifySettings = normalizeNotifySettings(changes.notifySettings.newValue);
  }
  if (changes.autoNotInterested) {
    autoNotInterestedEnabled = changes.autoNotInterested.newValue === true;
    if (autoNotInterestedEnabled) catchUpNotInterested();
  }
  if (!changes.blockedTagStats && !changes.bannedChannels && !changes.blockedTags) return;
  const { stats, bans } = await readStorageLocal();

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
  reconcileHiddenCards();
  filterStreams();
});
