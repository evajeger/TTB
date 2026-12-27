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

function txCategoryRulesFrom(raw) {
  const rules = {};
  if (!raw || typeof raw !== 'object') return rules;
  for (const [rawKey, value] of Object.entries(raw)) {
    const key = txNormKey(rawKey);
    if (!key) continue;
    rules[key] = {
      label: String(value?.label || rawKey).trim().replace(/\s+/g, ' ') || key,
      mode: txNormMode(value?.mode)
    };
  }
  return rules;
}

function txDedupeBanLogs(logs) {
  const byChannel = new Map();
  for (const entry of logs) {
    if (entry?.action !== 'ban') continue;
    const chKey = txNormChannel(entry?.channel);
    if (!chKey) continue;
    const ts = Number(entry?.blockedAt) || 0;
    const source = entry?.source === 'category' ? 'category' : 'other';
    const logKey = `${source}::${chKey}`;
    const prev = byChannel.get(logKey);
    if (!prev || ts >= (Number(prev.blockedAt) || 0)) {
      byChannel.set(logKey, {
        channel: String(entry.channel || chKey).trim(),
        tag: txNormKey(entry?.tag) || prev?.tag || '',
        action: 'ban',
        blockedAt: ts || Date.now(),
        ...(source === 'category' ? { source } : {})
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

// Переводить усі канали, заблоковані через тег, у режим тега (ban або ignore).
function txApplyModeToTagChannels(res, tagKey, mode) {
  const key = txNormKey(tagKey);
  const bans = txBansFrom(res);
  const logs = txLogsFrom(res);
  const targets = new Set(
    logs
      .filter((e) => e?.source !== 'category' && txNormKey(e?.tag) === key)
      .map((e) => txNormChannel(e?.channel))
      .filter(Boolean)
  );
  if (!targets.size) return null;

  const nextLogs = [];
  for (const e of logs) {
    const target = txNormChannel(e?.channel);
    const ownTag = e?.source !== 'category' && txNormKey(e?.tag) === key;
    // Змінюються лише записи цього тегу; записи інших тегів лишаються як були.
    nextLogs.push(targets.has(target) && ownTag ? { ...e, action: mode } : e);
  }

  for (const target of targets) {
    if (mode === 'ban') {
      bans.add(target);
    } else {
      // Ігнор діє на тег, тому канал розбанюється лише якщо немає іншого бану (іншого тегу або ручного).
      const otherBan = nextLogs.some((e) => e?.action === 'ban' && txNormChannel(e?.channel) === target);
      if (!otherBan) bans.delete(target);
    }
  }

  return {
    bannedChannels: [...bans],
    count: targets.size,
    blockedLogs: [
      ...txDedupeBanLogs(nextLogs),
      ...nextLogs.filter((e) => e?.action !== 'ban').slice(0, 200)
    ]
  };
}

// Видаляє записи тегу з журналу та знімає бани, які були лише через цей тег.
// Ручні бани та бани через інші теги лишаються.
function txRemoveTagChannels(res, tagKey) {
  const key = txNormKey(tagKey);
  const bans = txBansFrom(res);
  const logs = txLogsFrom(res);
  if (!logs.some((e) => e?.source !== 'category' && txNormKey(e?.tag) === key)) return null;

  const keep = logs.filter((e) => e?.source === 'category' || txNormKey(e?.tag) !== key);
  const affected = new Set(
    logs
      .filter((e) => e?.source !== 'category' && txNormKey(e?.tag) === key && e?.action === 'ban')
      .map((e) => txNormChannel(e?.channel))
      .filter(Boolean)
  );
  for (const target of affected) {
    const otherBan = keep.some((e) => e?.action === 'ban' && txNormChannel(e?.channel) === target);
    if (!otherBan) bans.delete(target);
  }

  return {
    bannedChannels: [...bans],
    blockedLogs: [
      ...txDedupeBanLogs(keep),
      ...keep.filter((e) => e?.action !== 'ban').slice(0, 200)
    ]
  };
}

function txRemoveCategoryBanEntries(res, categoryKey) {
  const key = txNormKey(categoryKey);
  const bans = txBansFrom(res);
  const logs = txLogsFrom(res);
  const removed = logs.filter((entry) =>
    entry?.source === 'category' && txNormKey(entry?.tag) === key
  );
  const kept = logs.filter((entry) =>
    entry?.source !== 'category' || txNormKey(entry?.tag) !== key
  );
  const affected = new Set(
    removed
      .filter((entry) => entry?.action === 'ban')
      .map((entry) => txNormChannel(entry?.channel))
      .filter(Boolean)
  );
  for (const channel of affected) {
    if (!kept.some((entry) => entry?.action === 'ban' && txNormChannel(entry?.channel) === channel)) {
      bans.delete(channel);
    }
  }
  return {
    bannedChannels: [...bans],
    blockedLogs: [
      ...txDedupeBanLogs(kept),
      ...kept.filter((entry) => entry?.action !== 'ban').slice(0, 200)
    ]
  };
}

function txApplyModeToCategoryChannels(res, categoryKey, mode) {
  const key = txNormKey(categoryKey);
  const bans = txBansFrom(res);
  const logs = txLogsFrom(res);
  const targets = new Set(
    logs
      .filter((entry) => entry?.source === 'category' && txNormKey(entry?.tag) === key)
      .map((entry) => txNormChannel(entry?.channel))
      .filter(Boolean)
  );
  if (!targets.size) return null;

  const nextLogs = logs.map((entry) =>
    entry?.source === 'category' && txNormKey(entry?.tag) === key
      ? { ...entry, action: mode }
      : entry
  );
  for (const channel of targets) {
    if (mode === 'ban') {
      bans.add(channel);
    } else if (!nextLogs.some((entry) =>
      entry?.action === 'ban' && txNormChannel(entry?.channel) === channel
    )) {
      bans.delete(channel);
    }
  }

  return {
    bannedChannels: [...bans],
    blockedLogs: [
      ...txDedupeBanLogs(nextLogs),
      ...nextLogs.filter((entry) => entry?.action !== 'ban').slice(0, 200)
    ]
  };
}

// Очищає записи за областю: тег (або всі теги) і тип (all / ban / ignore / manual).
// Бани знімаються лише тоді, коли немає іншої причини бану.
function txClearScope(res, tagKey, type) {
  const key = tagKey ? txNormKey(tagKey) : '';
  const bans = txBansFrom(res);
  const logs = txLogsFrom(res);
  const inScope = (e) => {
    if (e?.source === 'category' && tagKey) return false;
    if (key && txNormKey(e?.tag) !== key) return false;
    if (type === 'ignore') return e?.action === 'ignore';
    if (type === 'ban') return e?.action === 'ban';
    if (type === 'manual') return e?.action === 'ban' && i18n.isManualReason(e?.tag);
    return true;
  };
  const removed = logs.filter(inScope);
  const kept = logs.filter((e) => !inScope(e));

  const affected = new Set(
    removed.filter((e) => e?.action === 'ban').map((e) => txNormChannel(e?.channel)).filter(Boolean)
  );
  // Без вибраного тегу бани без журналу є ручними: їх теж очищаємо, якщо тип це охоплює.
  if (!key && type !== 'ignore') {
    for (const ch of bans) {
      if (!kept.some((e) => e?.action === 'ban' && txNormChannel(e?.channel) === ch)) affected.add(ch);
    }
  }
  for (const target of affected) {
    const otherBan = kept.some((e) => e?.action === 'ban' && txNormChannel(e?.channel) === target);
    if (!otherBan) bans.delete(target);
  }

  return {
    count: removed.length,
    bannedChannels: [...bans],
    blockedLogs: [
      ...txDedupeBanLogs(kept),
      ...kept.filter((e) => e?.action !== 'ban').slice(0, 200)
    ]
  };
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
    const res = await storageArea.get(['blockedTagStats', 'blockedTags', 'bannedChannels', 'blockedLogs']);
    const stats = txStatsFrom(res);
    const prev = stats[key];
    if (onlyExisting && !prev) return stats;
    const newMode = txNormMode(mode);
    stats[key] = {
      label: prev?.label || label || key,
      count: Number(prev?.count) || 0,
      mode: newMode
    };
    const payload = { blockedTagStats: stats, blockedTags: Object.keys(stats) };
    // Канали цього тегу отримують той самий статус, що й сам тег.
    if (prev?.mode !== newMode) {
      const channelPayload = txApplyModeToTagChannels(res, key, newMode);
      if (channelPayload) {
        // Лічильник показує поточну кількість заблокованих каналів, а не кількість переключень.
        const { count, ...rest } = channelPayload;
        stats[key] = { ...stats[key], count };
        Object.assign(payload, rest);
      }
    }
    await storageArea.set(payload);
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

  async setCategoryRule({ key, label, mode, onlyExisting = false, onlyNew = false }) {
    const cleanKey = txNormKey(key);
    if (!cleanKey) return {};
    const res = await storageArea.get(['blockedCategories', 'bannedChannels', 'blockedLogs']);
    const rules = txCategoryRulesFrom(res?.blockedCategories);
    const prev = rules[cleanKey];
    if (onlyExisting && !prev) return rules;
    if (onlyNew && prev) return rules;

    const nextMode = txNormMode(mode);
    rules[cleanKey] = {
      label: prev?.label || String(label || cleanKey).trim().replace(/\s+/g, ' ') || cleanKey,
      mode: nextMode
    };
    const payload = { blockedCategories: rules };
    if (prev && prev.mode !== nextMode) {
      const channelPayload = txApplyModeToCategoryChannels(res, cleanKey, nextMode);
      if (channelPayload) Object.assign(payload, channelPayload);
    }
    await storageArea.set(payload);
    return rules;
  },

  async removeCategoryRule({ key }) {
    const cleanKey = txNormKey(key);
    const res = await storageArea.get(['blockedCategories', 'bannedChannels', 'blockedLogs']);
    const rules = txCategoryRulesFrom(res?.blockedCategories);
    if (!rules[cleanKey]) return rules;
    delete rules[cleanKey];
    const cleaned = txRemoveCategoryBanEntries(res, cleanKey);
    await storageArea.set({ blockedCategories: rules, ...cleaned });
    return rules;
  },

  async removeTag({ key }) {
    const res = await storageArea.get(['blockedTagStats', 'blockedTags', 'bannedChannels', 'blockedLogs']);
    const stats = txStatsFrom(res);
    const payload = {};
    if (stats[key]) {
      delete stats[key];
      payload.blockedTagStats = stats;
      payload.blockedTags = Object.keys(stats);
    }
    const cleaned = txRemoveTagChannels(res, key);
    if (cleaned) Object.assign(payload, cleaned);
    if (!Object.keys(payload).length) return stats;
    await storageArea.set(payload);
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

  async clearScope({ tagKey = null, type = 'all' }) {
    const res = await storageArea.get(['bannedChannels', 'blockedLogs']);
    const cleaned = txClearScope(res, tagKey, type);
    await storageArea.set({ bannedChannels: cleaned.bannedChannels, blockedLogs: cleaned.blockedLogs });
    return cleaned.count;
  },

  async clearIgnores({ tagKey }) {
    const res = await storageArea.get(['blockedLogs']);
    const remaining = txLogsFrom(res).filter((entry) => {
      if (entry?.action === 'ban') return true;
      if (!tagKey) return false;
      if (entry?.source === 'category') return true;
      return txNormKey(entry?.tag) !== tagKey;
    });
    await storageArea.set({ blockedLogs: remaining });
    return true;
  },

  async importBackup({ parsed }) {
    const importedBans = Array.isArray(parsed?.bannedChannels) ? parsed.bannedChannels : [];
    const importedBanLogs = Array.isArray(parsed?.banLogs) ? parsed.banLogs : [];
    const res = await storageArea.get([
      'bannedChannels',
      'blockedLogs',
      'blockedTagStats',
      'blockedTags',
      'blockedCategories'
    ]);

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

    if (parsed?.blockedCategories && typeof parsed.blockedCategories === 'object') {
      const merged = txCategoryRulesFrom(res?.blockedCategories);
      for (const [key, rule] of Object.entries(txCategoryRulesFrom(parsed.blockedCategories))) {
        if (!merged[key]) merged[key] = rule;
      }
      payload.blockedCategories = merged;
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
