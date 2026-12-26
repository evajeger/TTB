if (typeof globalThis.TTB_I18N === 'undefined' && typeof importScripts === 'function') {
  importScripts('../shared/i18n.js');
}

const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const MENU_IGNORE_ID = 'ttb-ignore-tag';
const MENU_BAN_ID = 'ttb-ban-tag';
const MENU_BAN_CHANNEL_ID = 'ttb-ban-channel';
const TWITCH_PATTERNS = ['*://*.twitch.tv/*'];

async function setupContextMenus() {
  if (!extApi?.contextMenus) return;
  const lang = await i18n.loadLang(storageArea);
  extApi.contextMenus.removeAll(() => {
    extApi.contextMenus.create({
      id: MENU_IGNORE_ID,
      title: i18n.t(lang, 'contextMenu.ignoreTag'),
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
    extApi.contextMenus.create({
      id: MENU_BAN_ID,
      title: i18n.t(lang, 'contextMenu.banTag'),
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
    extApi.contextMenus.create({
      id: MENU_BAN_CHANNEL_ID,
      title: i18n.t(lang, 'contextMenu.banChannel'),
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
  });
}

extApi?.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    setupContextMenus();
  }
});

extApi.runtime.onInstalled?.addListener(() => {
  setupContextMenus();
});

extApi.contextMenus?.onClicked?.addListener(async (info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === MENU_IGNORE_ID || info.menuItemId === MENU_BAN_ID) {
    const action = info.menuItemId === MENU_BAN_ID ? 'ban' : 'ignore';
    try {
      await extApi.tabs.sendMessage(tab.id, {
        type: 'TTB_CONTEXT_TAG_ACTION',
        action,
        selectionText: info.selectionText || ''
      });
    } catch {
      // вкладка могла бути відкрита до перезавантаження розширення
    }
    return;
  }

  if (info.menuItemId === MENU_BAN_CHANNEL_ID) {
    try {
      await extApi.tabs.sendMessage(tab.id, {
        type: 'TTB_CONTEXT_BAN_CHANNEL',
        linkUrl: info.linkUrl || '',
        selectionText: info.selectionText || ''
      });
    } catch {
      // вкладка могла бути відкрита до перезавантаження розширення
    }
  }
});

extApi.action.onClicked.addListener(() => {
  extApi.tabs.create({
    url: extApi.runtime.getURL('src/pages/options/options.html')
  });
});

// ---------------------------------------------------------------------------
// Серіалізовані записи в storage.local.
// Вкладки Twitch і сторінки розширення не пишуть у сховище самі: вони надсилають
// іменовану операцію сюди, і фон виконує їх по одній. Тоді дві вкладки не затирають
// зміни одна одної (кожна операція читає актуальні дані прямо перед записом).
// ---------------------------------------------------------------------------
const TX_MANUAL_REASON = i18n.MANUAL_REASON_LEGACY;

const txNormKey = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
const txNormChannel = (s) => String(s || '').trim().toLowerCase();
const txNormMode = (m) => (m === 'ban' ? 'ban' : 'ignore');

function txNormalizeStats(raw) {
  const map = {};
  if (!raw || typeof raw !== 'object') return map;
  for (const [k, v] of Object.entries(raw)) {
    const key = txNormKey(k);
    if (!key) continue;
    map[key] = {
      label: String(v?.label || key).trim().replace(/\s+/g, ' ') || key,
      count: Math.max(Number(map[key]?.count) || 0, Number(v?.count) || 0),
      mode: txNormMode(v?.mode)
    };
  }
  return map;
}

// Статистика тегів з урахуванням старого формату (лише список blockedTags).
function txStatsFrom(res) {
  const map = txNormalizeStats(res?.blockedTagStats);
  if (!Object.keys(map).length && Array.isArray(res?.blockedTags)) {
    for (const t of res.blockedTags) {
      const k = txNormKey(t);
      if (k && !map[k]) map[k] = { label: k, count: 0, mode: 'ignore' };
    }
  }
  return map;
}

function txDedupeBanLogs(logs) {
  const byChannel = new Map();
  for (const entry of logs) {
    if (entry?.action !== 'ban') continue;
    const chKey = txNormChannel(entry?.channel);
    if (!chKey) continue;
    const ts = Number(entry?.blockedAt) || 0;
    const prev = byChannel.get(chKey);
    if (!prev || ts >= (Number(prev.blockedAt) || 0)) {
      byChannel.set(chKey, {
        channel: String(entry.channel || chKey).trim(),
        tag: txNormKey(entry?.tag) || prev?.tag || '',
        action: 'ban',
        blockedAt: ts || Date.now()
      });
    }
  }
  return [...byChannel.values()];
}

function txBansFrom(res) {
  return new Set((Array.isArray(res?.bannedChannels) ? res.bannedChannels : []).map(txNormChannel).filter(Boolean));
}

function txLogsFrom(res) {
  return Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
}

const TX = {
  // Підсумки з контентного скрипта: лічильники, логи ігнорів і нові бани.
  async applyDeltas({ increments = {}, logs = [], bans = [] }) {
    const res = await storageArea.get(['blockedTagStats', 'blockedTags', 'blockedLogs', 'bannedChannels']);
    const stats = txStatsFrom(res);
    for (const [key, add] of Object.entries(increments)) {
      const entry = stats[key];
      if (!entry) continue;
      stats[key] = {
        label: entry.label || key,
        count: (Number(entry.count) || 0) + (Number(add) || 0),
        mode: entry.mode
      };
    }
    const allBans = txBansFrom(res);
    for (const ch of bans) {
      const clean = txNormChannel(ch);
      if (clean) allBans.add(clean);
    }
    // Логи приходять у хронологічному порядку, а зберігаються найновіші першими.
    const combined = [...logs.slice().reverse(), ...txLogsFrom(res)];
    await storageArea.set({
      blockedTagStats: stats,
      blockedTags: Object.keys(stats),
      blockedLogs: [
        ...txDedupeBanLogs(combined),
        ...combined.filter((e) => e?.action !== 'ban').slice(0, 200)
      ],
      bannedChannels: [...allBans]
    });
    return true;
  },

  // Режим тегу з контентного скрипта або зі сторінки опцій.
  async setTagMode({ key, label, mode, onlyExisting = false }) {
    const res = await storageArea.get(['blockedTagStats', 'blockedTags']);
    const stats = txStatsFrom(res);
    const prev = stats[key];
    if (onlyExisting && !prev) return stats;
    stats[key] = {
      label: prev?.label || label || key,
      count: Number(prev?.count) || 0,
      mode: txNormMode(mode)
    };
    await storageArea.set({ blockedTagStats: stats, blockedTags: Object.keys(stats) });
    return stats;
  },

  async addTag({ label }) {
    const raw = String(label || '').trim().replace(/\s+/g, ' ');
    const key = txNormKey(raw);
    const res = await storageArea.get(['blockedTagStats', 'blockedTags']);
    const stats = txStatsFrom(res);
    if (!key || stats[key]) return stats;
    stats[key] = { label: raw || key, count: 0, mode: 'ignore' };
    await storageArea.set({ blockedTagStats: stats, blockedTags: Object.keys(stats) });
    return stats;
  },

  async removeTag({ key }) {
    const res = await storageArea.get(['blockedTagStats', 'blockedTags']);
    const stats = txStatsFrom(res);
    if (!stats[key]) return stats;
    delete stats[key];
    await storageArea.set({ blockedTagStats: stats, blockedTags: Object.keys(stats) });
    return stats;
  },

  async banChannel({ display }) {
    const key = txNormChannel(display);
    const res = await storageArea.get(['bannedChannels', 'blockedLogs']);
    const bans = txBansFrom(res);
    const alreadyBanned = bans.has(key);
    bans.add(key);
    const combined = [
      { channel: display, tag: TX_MANUAL_REASON, action: 'ban', blockedAt: Date.now() },
      ...txLogsFrom(res)
    ];
    await storageArea.set({
      bannedChannels: [...bans],
      blockedLogs: [
        ...txDedupeBanLogs(combined),
        ...combined.filter((e) => e?.action !== 'ban').slice(0, 200)
      ]
    });
    return { alreadyBanned };
  },

  // Режим ban/ignore для окремого каналу на сторінці тегу.
  async setChannelMode({ channel, entryTag, mode }) {
    const target = txNormChannel(channel);
    if (!target) return false;
    const res = await storageArea.get(['bannedChannels', 'blockedLogs']);
    const bans = txBansFrom(res);
    const logs = txLogsFrom(res);
    const now = Date.now();
    const effectiveTag = txNormKey(entryTag);

    if (mode === 'ban') {
      bans.add(target);
      const remainingLogs = logs.filter((e) => txNormChannel(e?.channel) !== target);
      const updatedBans = txDedupeBanLogs([
        { channel, tag: effectiveTag, action: 'ban', blockedAt: now },
        ...logs.filter((e) => e?.action === 'ban')
      ]);
      const ignoreLogs = remainingLogs.filter((e) => e?.action !== 'ban').slice(0, 200);
      await storageArea.set({ bannedChannels: [...bans], blockedLogs: [...updatedBans, ...ignoreLogs] });
    } else {
      bans.delete(target);
      const updatedLogs = logs.map((e) =>
        txNormChannel(e?.channel) === target
          ? { ...e, action: 'ignore', tag: txNormKey(e?.tag) || effectiveTag }
          : e
      );
      if (!updatedLogs.some((e) => txNormChannel(e?.channel) === target)) {
        updatedLogs.unshift({ channel, tag: effectiveTag, action: 'ignore', blockedAt: now });
      }
      const banLogs = txDedupeBanLogs(
        updatedLogs.filter((e) => e?.action === 'ban' && bans.has(txNormChannel(e?.channel)))
      );
      const ignoreLogs = updatedLogs.filter((e) => e?.action !== 'ban').slice(0, 200);
      await storageArea.set({ bannedChannels: [...bans], blockedLogs: [...banLogs, ...ignoreLogs] });
    }
    return true;
  },

  async unbanChannel({ channel }) {
    const target = txNormChannel(channel);
    if (!target) return false;
    const res = await storageArea.get(['bannedChannels', 'blockedLogs']);
    const bans = Array.isArray(res?.bannedChannels) ? res.bannedChannels : [];
    await storageArea.set({
      bannedChannels: bans.filter((ch) => txNormChannel(ch) !== target),
      blockedLogs: txLogsFrom(res).filter((e) => txNormChannel(e?.channel) !== target)
    });
    return true;
  },

  async clearIgnores({ tagKey }) {
    const res = await storageArea.get(['blockedLogs']);
    const remaining = txLogsFrom(res).filter((entry) => {
      if (entry?.action === 'ban') return true;
      if (!tagKey) return false;
      return txNormKey(entry?.tag) !== tagKey;
    });
    await storageArea.set({ blockedLogs: remaining });
    return true;
  },

  async importBackup({ parsed }) {
    const importedBans = Array.isArray(parsed?.bannedChannels) ? parsed.bannedChannels : [];
    const importedBanLogs = Array.isArray(parsed?.banLogs) ? parsed.banLogs : [];
    const res = await storageArea.get(['bannedChannels', 'blockedLogs', 'blockedTagStats', 'blockedTags']);

    const mergedBans = txBansFrom(res);
    for (const ch of importedBans) {
      const clean = txNormChannel(ch);
      if (clean) mergedBans.add(clean);
    }

    const currentLogs = txLogsFrom(res);
    const mergedBanLogs = txDedupeBanLogs([...importedBanLogs, ...currentLogs]);
    const ignoreLogs = currentLogs.filter((e) => e?.action !== 'ban').slice(0, 200);

    const payload = {
      bannedChannels: [...mergedBans],
      blockedLogs: [...mergedBanLogs, ...ignoreLogs]
    };

    if (parsed?.blockedTagStats && typeof parsed.blockedTagStats === 'object') {
      const merged = txStatsFrom(res);
      for (const [key, info] of Object.entries(txNormalizeStats(parsed.blockedTagStats))) {
        const prev = merged[key];
        merged[key] = {
          label: prev?.label || info.label,
          count: Math.max(Number(prev?.count) || 0, Number(info.count) || 0),
          mode: prev ? prev.mode : info.mode
        };
      }
      payload.blockedTagStats = merged;
      payload.blockedTags = Object.keys(merged);
    }

    await storageArea.set(payload);
    return importedBans.length;
  },

  async pruneLogsOnStartup() {
    const res = await storageArea.get(['blockedLogs']);
    await storageArea.set({ blockedLogs: txLogsFrom(res).filter((e) => e?.action === 'ban') });
    return true;
  }
};

// Операції виконуються строго одна за одною, незалежно від того, з якої вкладки прийшли.
let txChain = Promise.resolve();

function runTx(name, args) {
  const handler = TX[name];
  if (!handler) return Promise.reject(new Error(`Unknown tx: ${name}`));
  const next = txChain.then(() => handler(args || {}));
  txChain = next.catch(() => {});
  return next;
}

extApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'TTB_TX') return false;
  runTx(message.name, message.args).then(
    (result) => sendResponse({ ok: true, result }),
    (err) => sendResponse({ ok: false, error: String(err?.message || err) })
  );
  return true;
});

extApi.runtime.onStartup?.addListener(() => {
  setupContextMenus();
  if (!storageArea) return;
  runTx('pruneLogsOnStartup').catch(() => {
    // ігноруємо помилки при старті
  });
});
