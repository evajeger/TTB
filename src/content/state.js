const extApi = globalThis.browser ?? globalThis.chrome;
const localArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

let currentLang = i18n.detectDefaultLang();
const t = (key, vars) => i18n.t(currentLang, key, vars);

let tagMap = {};
let categoryMap = {};
let bannedChannels = new Set();

const DEFAULT_NOTIFY_SETTINGS = {
  enabled: true,
  ignore: true,
  ban: true,
  bannedChannel: true,
  mutedTags: [],
  mutedCategories: []
};
let notifySettings = { ...DEFAULT_NOTIFY_SETTINGS };
let autoNotInterestedEnabled = false;
// Для яких блоків натискати «Нецікаво»: ignore (тег «ігнор») і/або ban (тег «бан» або бан каналу).
let autoNotInterestedFor = { ignore: true, ban: true };
const restoredCards = new WeakMap();

// Частковий збіг зберігається окремо для тегів і категорій, щоб однакові назви не конфліктували.
let partialTagSet = new Set();
let partialCategorySet = new Set();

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
      mode: normalizeMode(value?.mode),
      count: Math.max(Number(value?.count) || 0, 0)
    };
  }
  return map;
}

function findMatchingCategoryKey(card) {
  const categories = extractCategoryTexts(card);
  if (card.classList?.contains('game-card') || card.closest?.('.game-card')) {
    card.querySelectorAll('a[href*="/directory/category/"]').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/\/directory\/category\/([^/?#]+)/i);
      if (!match) return;
      const slug = decodeURIComponent(match[1]).toLowerCase();
      categories.push(normalizeTagKey(slug));
      categories.push(normalizeTagKey(slug.replace(/-/g, ' ')));
    });
  }
  const exactMatch = categories.find((category) => categoryMap[category]);
  if (exactMatch) return exactMatch;
  for (const category of categories) {
    for (const key of partialCategorySet) {
      if (categoryMap[key] && category.includes(key)) return key;
    }
  }
  return null;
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
    mutedTags: Array.isArray(raw?.mutedTags) ? raw.mutedTags.map(normalizeTagKey).filter(Boolean) : [],
    mutedCategories: Array.isArray(raw?.mutedCategories)
      ? raw.mutedCategories.map(normalizeTagKey).filter(Boolean)
      : []
  };
}

function shouldNotify(type, tagKey, ruleType = 'tag') {
  if (!notifySettings.enabled || !notifySettings[type]) return false;
  const mutedRules = ruleType === 'category' ? notifySettings.mutedCategories : notifySettings.mutedTags;
  return !(tagKey && mutedRules.includes(tagKey));
}

let pendingIncrements = {};
let pendingCategoryIncrements = {};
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

