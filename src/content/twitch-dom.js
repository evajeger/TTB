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
    const categoryIncrements = pendingCategoryIncrements;
    const newLogs = pendingLogs;
    const newBans = [...pendingBans];

    pendingIncrements = {};
    pendingCategoryIncrements = {};
    pendingLogs = [];
    pendingBans.clear();

    if (
      Object.keys(increments).length === 0 &&
      Object.keys(categoryIncrements).length === 0 &&
      newLogs.length === 0 &&
      newBans.length === 0
    ) {
      return;
    }

    isFlushing = true;
    try {
      const res = await txCall('applyDeltas', { increments, categoryIncrements, logs: newLogs, bans: newBans });
      if (!res.ok) {
        for (const [key, addCount] of Object.entries(increments)) {
          pendingIncrements[key] = (pendingIncrements[key] || 0) + addCount;
        }
        for (const [key, addCount] of Object.entries(categoryIncrements)) {
          pendingCategoryIncrements[key] = (pendingCategoryIncrements[key] || 0) + addCount;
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
  document.querySelectorAll('.game-card').forEach((el) => cards.add(el));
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

function syncCardMenuButtons() {
  if (!globalThis.__TTB_ATTACHED_CARD_MENU_CARDS) {
    globalThis.__TTB_ATTACHED_CARD_MENU_CARDS = new WeakSet();
  }
  const attached = globalThis.__TTB_ATTACHED_CARD_MENU_CARDS;
  if (location.pathname.startsWith('/directory/category/')) {
    const h1 = document.querySelector('h1.tw-title, h1[class*="tw-title"]');
    const titleHost = h1?.parentElement;
    if (titleHost) {
      titleHost.querySelector(':scope > [data-ttb-card-action]')?.remove();
      delete titleHost.dataset.ttbCategoryPage;
      attached.delete(titleHost);
    }
    const actionHost = document.querySelector('.hZDKVL');
    if (actionHost) {
      actionHost.dataset.ttbCategoryPage = '1';
      if (attached.has(actionHost)) {
        if (!actionHost.querySelector('[data-ttb-card-action]')) attached.delete(actionHost);
      }
      if (!attached.has(actionHost)) {
        attached.add(actionHost);
        globalThis.TTB_CARD_MENU?.attach(actionHost, { inline: true });
      }
    }
  }
  for (const card of findStreamCards()) {
    if (!extractChannelName(card)) continue;
    if (attached.has(card)) {
      if (!card.querySelector(':scope > [data-ttb-card-action]')) attached.delete(card);
      else continue;
    }
    attached.add(card);
    globalThis.TTB_CARD_MENU?.attach(card);
  }
  document.querySelectorAll('.game-card').forEach((card) => {
    if (extractCategoryTexts(card).length) {
      if (attached.has(card)) {
        if (!card.querySelector(':scope > [data-ttb-card-action]')) attached.delete(card);
        else return;
      }
      attached.add(card);
      globalThis.TTB_CARD_MENU?.attach(card);
    }
  });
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
  if (
    card?.dataset?.ttbCategoryPage === '1' ||
    card?.closest?.('[data-ttb-category-page="1"]')
  ) {
    const h1 = card.querySelector?.('h1') || document.querySelector('h1.tw-title, h1[class*="tw-title"]');
    const title = h1?.getAttribute?.('title') || h1?.innerText || h1?.textContent || '';
    const text = normalizeTagKey(title);
    if (text) texts.add(text);
    return [...texts];
  }
  const gameCard = card.classList?.contains('game-card')
    ? card
    : card.closest('.game-card');
  if (gameCard) {
    const title =
      gameCard.querySelector('[data-test-selector="tw-card-title"] h2') ||
      gameCard.querySelector('h2[title]') ||
      gameCard.querySelector('[data-a-target="tw-box-art-card-link"] img');
    if (title) {
      const raw =
        title.getAttribute?.('title') ||
        title.getAttribute?.('alt') ||
        title.innerText ||
        title.textContent ||
        '';
      const text = normalizeTagKey(raw);
      if (text) texts.add(text);
    }
    return [...texts];
  }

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

