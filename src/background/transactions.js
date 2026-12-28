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
    async applyDeltas({ increments = {}, categoryIncrements = {}, logs = [], bans = [] }) {
      const res = await storageArea.get([
        'blockedTagStats',
        'blockedTags',
        'blockedCategories',
        'blockedLogs',
        'bannedChannels'
      ]);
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
      const categories = txCategoryRulesFrom(res?.blockedCategories);
      for (const [key, add] of Object.entries(categoryIncrements)) {
        const entry = categories[key];
        if (!entry) continue;
        categories[key] = {
          ...entry,
          count: (Number(entry.count) || 0) + (Number(add) || 0)
        };
      }
      const allBans = txBansFrom(res);
      for (const ch of bans) {
        const clean = txNormChannel(ch);
        if (clean) allBans.add(clean);
      }
      // Логи приходять у хронологічному порядку, а зберігаються найновіші першими.
      const combined = [...logs.slice().reverse(), ...txLogsFrom(res)];
      const payload = {
        blockedTagStats: stats,
        blockedTags: Object.keys(stats),
        blockedLogs: [
          ...txDedupeBanLogs(combined),
          ...combined.filter((e) => e?.action !== 'ban').slice(0, 200)
        ],
        bannedChannels: [...allBans]
      };
      if (Object.keys(categoryIncrements).length) payload.blockedCategories = categories;
      await storageArea.set(payload);
      return true;
    },

    async syncCategoryCounts() {
      const res = await storageArea.get(['blockedCategories', 'blockedLogs']);
      const categories = txCategoryRulesFrom(res?.blockedCategories);
      const counts = new Map();
      for (const entry of txLogsFrom(res)) {
        if (entry?.source !== 'category') continue;
        const key = txNormKey(entry?.tag);
        if (!categories[key]) continue;
        let count = counts.get(key);
        if (!count) {
          count = { ignores: 0, bannedChannels: new Set() };
          counts.set(key, count);
        }
        if (entry.action === 'ban') {
          const channel = txNormChannel(entry.channel);
          if (channel) count.bannedChannels.add(channel);
        } else if (entry.action === 'ignore') {
          count.ignores += 1;
        }
      }

      let changed = false;
      for (const [key, count] of counts) {
        const observed = count.ignores + count.bannedChannels.size;
        if (observed > categories[key].count) {
          categories[key] = { ...categories[key], count: observed };
          changed = true;
        }
      }
      if (changed) await storageArea.set({ blockedCategories: categories });
      return categories;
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
        mode: nextMode,
        count: Number(prev?.count) || 0
      };
      const payload = { blockedCategories: rules };
      if (prev && prev.mode !== nextMode) {
        const channelPayload = txApplyModeToCategoryChannels(res, cleanKey, nextMode);
        if (channelPayload) Object.assign(payload, channelPayload);
      }
      await storageArea.set(payload);
      return rules;
    },

    async setRulePreferences({ type, key, label, mode, notify, partial }) {
      const cleanType = type === 'category' ? 'category' : 'tag';
      const cleanKey = txNormKey(key);
      if (!cleanKey) return { ok: false, reason: 'invalid' };

      const res = await storageArea.get([
        'blockedTagStats',
        'blockedTags',
        'blockedCategories',
        'bannedChannels',
        'blockedLogs',
        'partialTags',
        'partialCategories',
        'notifySettings'
      ]);
      const stats = txStatsFrom(res);
      const categories = txCategoryRulesFrom(res?.blockedCategories);

      if (cleanType === 'tag' && categories[cleanKey]) {
        return { ok: false, reason: 'conflict' };
      }
      if (cleanType === 'category' && stats[cleanKey]) {
        return { ok: false, reason: 'conflict' };
      }

      const nextMode = txNormMode(mode);
      const payload = {};
      if (cleanType === 'tag') {
        const prev = stats[cleanKey];
        stats[cleanKey] = {
          label: prev?.label || String(label || cleanKey).trim().replace(/\s+/g, ' ') || cleanKey,
          count: Number(prev?.count) || 0,
          mode: nextMode
        };
        payload.blockedTagStats = stats;
        payload.blockedTags = Object.keys(stats);
        if (prev && prev.mode !== nextMode) {
          const channelPayload = txApplyModeToTagChannels(res, cleanKey, nextMode);
          if (channelPayload) {
            const { count, ...rest } = channelPayload;
            stats[cleanKey] = { ...stats[cleanKey], count };
            payload.blockedTagStats = stats;
            Object.assign(payload, rest);
          }
        }
      } else {
        const prev = categories[cleanKey];
        categories[cleanKey] = {
          label: prev?.label || String(label || cleanKey).trim().replace(/\s+/g, ' ') || cleanKey,
          mode: nextMode,
          count: Number(prev?.count) || 0
        };
        payload.blockedCategories = categories;
        if (prev && prev.mode !== nextMode) {
          const channelPayload = txApplyModeToCategoryChannels(res, cleanKey, nextMode);
          if (channelPayload) Object.assign(payload, channelPayload);
        }
      }

      const partialKey = cleanType === 'tag' ? 'partialTags' : 'partialCategories';
      const otherPartialKey = cleanType === 'tag' ? 'partialCategories' : 'partialTags';
      const partialSet = new Set(
        (Array.isArray(res?.[partialKey]) ? res[partialKey] : [])
          .map(txNormKey)
          .filter(Boolean)
      );
      const otherPartial = (Array.isArray(res?.[otherPartialKey]) ? res[otherPartialKey] : [])
        .filter((item) => txNormKey(item) !== cleanKey);
      if (partial === true) partialSet.add(cleanKey);
      else partialSet.delete(cleanKey);
      payload[partialKey] = [...partialSet];
      payload[otherPartialKey] = otherPartial;

      const notifySettings = res?.notifySettings && typeof res.notifySettings === 'object'
        ? res.notifySettings
        : {};
      const mutedKey = cleanType === 'tag' ? 'mutedTags' : 'mutedCategories';
      const mutedSet = new Set(
        (Array.isArray(notifySettings[mutedKey]) ? notifySettings[mutedKey] : [])
          .map(txNormKey)
          .filter(Boolean)
      );
      if (notify === false) mutedSet.add(cleanKey);
      else mutedSet.delete(cleanKey);
      payload.notifySettings = { ...notifySettings, [mutedKey]: [...mutedSet] };

      await storageArea.set(payload);
      return { ok: true, type: cleanType, key: cleanKey };
    },

    async moveRuleType({ key, from, to }) {
      const cleanKey = txNormKey(key);
      if (!cleanKey || !['tag', 'category'].includes(from) || !['tag', 'category'].includes(to) || from === to) {
        return { moved: false, reason: 'invalid' };
      }

      const res = await storageArea.get([
        'blockedTagStats',
        'blockedTags',
        'blockedCategories',
        'bannedChannels',
        'blockedLogs',
        'partialTags',
        'partialCategories',
        'notifySettings'
      ]);
      const stats = txStatsFrom(res);
      const categories = txCategoryRulesFrom(res?.blockedCategories);
      const sourceRule = from === 'tag' ? stats[cleanKey] : categories[cleanKey];
      const destinationRule = to === 'tag' ? stats[cleanKey] : categories[cleanKey];
      if (!sourceRule) return { moved: false, reason: 'missing' };
      if (destinationRule) return { moved: false, reason: 'exists' };

      const payload = {};
      if (from === 'tag') {
        delete stats[cleanKey];
        categories[cleanKey] = {
          label: sourceRule.label || cleanKey,
          mode: sourceRule.mode,
          count: Number(sourceRule.count) || 0
        };
        payload.blockedTagStats = stats;
        payload.blockedTags = Object.keys(stats);
        payload.blockedCategories = categories;
        const cleaned = txRemoveTagChannels(res, cleanKey);
        if (cleaned) Object.assign(payload, cleaned);

        const partialTags = Array.isArray(res?.partialTags) ? res.partialTags : [];
        const partialCategories = Array.isArray(res?.partialCategories) ? res.partialCategories : [];
        const wasPartial = partialTags.some((tag) => txNormKey(tag) === cleanKey);
        payload.partialTags = partialTags.filter((tag) => txNormKey(tag) !== cleanKey);
        payload.partialCategories = partialCategories.filter((tag) => txNormKey(tag) !== cleanKey);
        if (wasPartial) payload.partialCategories.push(cleanKey);
        const notifySettings = res?.notifySettings && typeof res.notifySettings === 'object'
          ? res.notifySettings
          : {};
        const mutedTags = Array.isArray(notifySettings.mutedTags) ? notifySettings.mutedTags : [];
        const mutedCategories = Array.isArray(notifySettings.mutedCategories) ? notifySettings.mutedCategories : [];
        const wasMuted = mutedTags.some((tag) => txNormKey(tag) === cleanKey);
        payload.notifySettings = {
          ...notifySettings,
          mutedTags: mutedTags.filter((tag) => txNormKey(tag) !== cleanKey),
          mutedCategories: mutedCategories.filter((tag) => txNormKey(tag) !== cleanKey)
        };
        if (wasMuted) payload.notifySettings.mutedCategories.push(cleanKey);
      } else {
        delete categories[cleanKey];
        stats[cleanKey] = {
          label: sourceRule.label || cleanKey,
          count: Number(sourceRule.count) || 0,
          mode: sourceRule.mode
        };
        payload.blockedCategories = categories;
        payload.blockedTagStats = stats;
        payload.blockedTags = Object.keys(stats);
        Object.assign(payload, txRemoveCategoryBanEntries(res, cleanKey));
        const partialCategories = Array.isArray(res?.partialCategories) ? res.partialCategories : [];
        const partialTags = Array.isArray(res?.partialTags) ? res.partialTags : [];
        const wasPartial = partialCategories.some((rule) => txNormKey(rule) === cleanKey);
        payload.partialCategories = partialCategories.filter((rule) => txNormKey(rule) !== cleanKey);
        payload.partialTags = partialTags.filter((rule) => txNormKey(rule) !== cleanKey);
        if (wasPartial) payload.partialTags.push(cleanKey);
        const notifySettings = res?.notifySettings && typeof res.notifySettings === 'object'
          ? res.notifySettings
          : {};
        const mutedCategories = Array.isArray(notifySettings.mutedCategories) ? notifySettings.mutedCategories : [];
        const mutedTags = Array.isArray(notifySettings.mutedTags) ? notifySettings.mutedTags : [];
        const wasMuted = mutedCategories.some((rule) => txNormKey(rule) === cleanKey);
        payload.notifySettings = {
          ...notifySettings,
          mutedCategories: mutedCategories.filter((rule) => txNormKey(rule) !== cleanKey),
          mutedTags: mutedTags.filter((rule) => txNormKey(rule) !== cleanKey)
        };
        if (wasMuted) payload.notifySettings.mutedTags.push(cleanKey);
      }

      await storageArea.set(payload);
      return {
        moved: true,
        stats,
        categories,
        partialTags: payload.partialTags ?? res?.partialTags ?? [],
        partialCategories: payload.partialCategories ?? res?.partialCategories ?? [],
        notifySettings: payload.notifySettings ?? res?.notifySettings ?? {}
      };
    },

    async removeCategoryRule({ key }) {
      const cleanKey = txNormKey(key);
      const res = await storageArea.get([
        'blockedCategories',
        'bannedChannels',
        'blockedLogs',
        'partialCategories',
        'notifySettings'
      ]);
      const rules = txCategoryRulesFrom(res?.blockedCategories);
      if (!rules[cleanKey]) return rules;
      delete rules[cleanKey];
      const cleaned = txRemoveCategoryBanEntries(res, cleanKey);
      const notifySettings = res?.notifySettings && typeof res.notifySettings === 'object'
        ? res.notifySettings
        : {};
      await storageArea.set({
        blockedCategories: rules,
        partialCategories: Array.isArray(res?.partialCategories)
          ? res.partialCategories.filter((rule) => txNormKey(rule) !== cleanKey)
          : [],
        notifySettings: {
          ...notifySettings,
          mutedCategories: Array.isArray(notifySettings.mutedCategories)
            ? notifySettings.mutedCategories.filter((rule) => txNormKey(rule) !== cleanKey)
            : []
        },
        ...cleaned
      });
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
      const res = await storageArea.get([
        'bannedChannels',
        'blockedLogs',
        'blockedTagStats',
        'blockedTags',
        'blockedCategories'
      ]);
      const cleaned = txClearScope(res, tagKey, type);
      const payload = {
        bannedChannels: cleaned.bannedChannels,
        blockedLogs: cleaned.blockedLogs
      };
      if (type === 'all') {
        // Clearing a complete scope also resets its displayed block count.
        const stats = txStatsFrom(res);
        const categories = txCategoryRulesFrom(res?.blockedCategories);
        const key = tagKey ? txNormKey(tagKey) : '';
        if (key) {
          if (stats[key]) stats[key] = { ...stats[key], count: 0 };
        } else {
          for (const [ruleKey, rule] of Object.entries(stats)) {
            stats[ruleKey] = { ...rule, count: 0 };
          }
          for (const [ruleKey, rule] of Object.entries(categories)) {
            categories[ruleKey] = { ...rule, count: 0 };
          }
        }
        payload.blockedTagStats = stats;
        payload.blockedTags = Object.keys(stats);
        if (!key) payload.blockedCategories = categories;
      }
      await storageArea.set(payload);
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
          const prev = merged[key];
          merged[key] = prev
            ? { ...prev, count: Math.max(Number(prev.count) || 0, Number(rule.count) || 0) }
            : rule;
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
    if (!storageArea) return;
    runTx('syncCategoryCounts')
      .then(() => runTx('pruneLogsOnStartup'))
      .catch(() => {
        // ігноруємо помилки при старті
      });
  });

  global.TTB_BACKGROUND_TRANSACTIONS = true;
})(globalThis);
