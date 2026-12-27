(function (global) {
  const extApi = global.browser ?? global.chrome;
  const storageArea = extApi?.storage?.local;
  if (typeof global.TTB_TX_HELPERS === 'undefined' && typeof importScripts === 'function') {
    importScripts('transaction-rules.js');
  }
  const {
    TX_MANUAL_REASON,
    txNormKey,
    txNormChannel,
    txNormMode,
    txNormalizeStats,
    txStatsFrom,
    txCategoryRulesFrom,
    txDedupeBanLogs,
    txBansFrom,
    txLogsFrom,
    txApplyModeToTagChannels,
    txRemoveTagChannels,
    txRemoveCategoryBanEntries,
    txApplyModeToCategoryChannels,
    txClearScope
  } = global.TTB_TX_HELPERS;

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
    globalThis.TTB_CONTEXT_MENUS.setup();
    if (!storageArea) return;
    runTx('pruneLogsOnStartup').catch(() => {
      // ігноруємо помилки при старті
    });
  });

  global.TTB_BACKGROUND_TRANSACTIONS = true;
})(globalThis);
