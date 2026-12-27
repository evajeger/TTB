(function (global) {
  const i18n = global.TTB_I18N;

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
        mode: txNormMode(value?.mode),
        count: Math.max(Number(value?.count) || 0, 0)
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

  global.TTB_TX_HELPERS = {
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
  };
})(globalThis);
