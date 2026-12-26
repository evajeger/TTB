const extApi = globalThis.browser ?? globalThis.chrome;
const localArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const params = new URLSearchParams(location.search);
const tagKey = String(params.get('tag') || '').trim().toLocaleLowerCase('uk');

const titleEl = document.getElementById('title');
const metaEl = document.getElementById('meta');
const statusEl = document.getElementById('status');
const rowsEl = document.getElementById('rows');
const clearIgnoreBtn = document.getElementById('clearIgnoreBtn');
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const importFile = document.getElementById('importFile');
const searchInput = document.getElementById('searchInput');
const typeSelect = document.getElementById('typeSelect');

const MANUAL_REASON = i18n.MANUAL_REASON_LEGACY;
let currentLang = i18n.detectDefaultLang();
let allRows = [];
let searchQuery = '';
let typeMode = 'all';

const t = (key, vars) => i18n.t(currentLang, key, vars);

function applyLanguage() {
  document.title = t('tag.pageTitle');
  i18n.applyDom(currentLang);
  titleEl.textContent = tagKey ? t('tag.titleTag', { tag: tagKey }) : t('tag.titleAll');
  clearIgnoreBtn.textContent = tagKey ? t('tag.clearTagIgnores') : t('tag.clearAllIgnores');
}

const normChannel = (ch) => String(ch || '').trim().toLowerCase();
const normTag = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
const normMode = (m) => (m === 'ban' ? 'ban' : 'ignore');

function normalizeTagStats(rawStats) {
  const map = {};
  if (!rawStats || typeof rawStats !== 'object') return map;
  for (const [k, v] of Object.entries(rawStats)) {
    const key = normTag(k);
    if (!key) continue;
    map[key] = {
      label: String(v?.label || key).trim().replace(/\s+/g, ' ') || key,
      count: Math.max(Number(map[key]?.count) || 0, Number(v?.count) || 0),
      mode: normMode(v?.mode)
    };
  }
  return map;
}

function setStatus(msg, isError = false) {
  statusEl.style.color = isError ? '#ff8787' : '#69db7c';
  statusEl.textContent = msg || '';
}

function formatDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(i18n.getDateLocale(currentLang), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function dedupeBanLogs(logs) {
  const byChannel = new Map();
  for (const entry of logs) {
    if (entry?.action !== 'ban') continue;
    const chKey = normChannel(entry?.channel);
    if (!chKey) continue;
    const ts = Number(entry?.blockedAt) || 0;
    const prev = byChannel.get(chKey);
    if (!prev || ts >= (Number(prev.blockedAt) || 0)) {
      byChannel.set(chKey, {
        channel: String(entry.channel || chKey).trim(),
        tag: normTag(entry?.tag) || prev?.tag || '',
        action: 'ban',
        blockedAt: ts || Date.now(),
        hits: 1
      });
    }
  }
  return [...byChannel.values()];
}

function normalizeEntries(logs, bannedSet) {
  const ignoreByChannel = new Map();

  for (const entry of logs) {
    const channel = String(entry?.channel || 'невідомий канал').trim();
    const chKey = normChannel(channel);
    if (!chKey) continue;

    const isBanned = bannedSet.has(chKey) || entry?.action === 'ban';
    if (isBanned) continue;

    const ts = Number(entry?.blockedAt) || 0;
    const tag = normTag(entry?.tag) || tagKey;
    const prev = ignoreByChannel.get(chKey);

    if (!prev) {
      ignoreByChannel.set(chKey, {
        channel,
        tag,
        action: 'ignore',
        blockedAt: ts,
        hits: 1
      });
    } else {
      prev.hits += 1;
      if (ts > prev.blockedAt) prev.blockedAt = ts;
    }
  }

  const banRows = dedupeBanLogs(logs).filter((r) => bannedSet.has(normChannel(r.channel)));
  if (!tagKey) {
    const loggedBans = new Set(banRows.map((r) => normChannel(r.channel)));
    for (const ch of bannedSet) {
      if (!loggedBans.has(ch)) {
        banRows.push({
          channel: ch,
          tag: MANUAL_REASON,
          action: 'ban',
          blockedAt: 0,
          hits: 1
        });
      }
    }
  }
  return [...banRows, ...ignoreByChannel.values()].sort(
    (a, b) => (b.action === 'ban') - (a.action === 'ban') || b.blockedAt - a.blockedAt
  );
}

async function setChannelAction(channel, entryTag, nextAction) {
  const target = normChannel(channel);
  if (!target) return;
  const action = nextAction === 'ban' ? 'ban' : 'ignore';

  const res = await localArea.get(['bannedChannels', 'blockedLogs']);
  const bans = new Set(
    (Array.isArray(res?.bannedChannels) ? res.bannedChannels : [])
      .map(normChannel)
      .filter(Boolean)
  );
  const logs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
  const now = Date.now();
  const effectiveTag = normTag(entryTag) || tagKey || '';

  if (action === 'ban') {
    bans.add(target);
    const remainingLogs = logs.filter((e) => normChannel(e?.channel) !== target);
    const updatedBans = dedupeBanLogs([
      { channel, tag: effectiveTag, action: 'ban', blockedAt: now },
      ...logs.filter((e) => e?.action === 'ban')
    ]);
    const ignoreLogs = remainingLogs.filter((e) => e?.action !== 'ban').slice(0, 200);
    await localArea.set({
      bannedChannels: [...bans],
      blockedLogs: [...updatedBans, ...ignoreLogs]
    });
    setStatus(t('tag.statusSetBan', { channel }));
  } else {
    bans.delete(target);
    const updatedLogs = logs.map((e) =>
      normChannel(e?.channel) === target
        ? { ...e, action: 'ignore', tag: normTag(e?.tag) || effectiveTag }
        : e
    );
    const hasEntry = updatedLogs.some((e) => normChannel(e?.channel) === target);
    if (!hasEntry) {
      updatedLogs.unshift({ channel, tag: effectiveTag, action: 'ignore', blockedAt: now });
    }
    const banLogs = dedupeBanLogs(updatedLogs.filter((e) => e?.action === 'ban' && bans.has(normChannel(e?.channel))));
    const ignoreLogs = updatedLogs.filter((e) => e?.action !== 'ban').slice(0, 200);
    await localArea.set({
      bannedChannels: [...bans],
      blockedLogs: [...banLogs, ...ignoreLogs]
    });
    setStatus(t('tag.statusSetIgnore', { channel }));
  }

  render();
}

async function unblockChannel(channel) {
  const target = normChannel(channel);
  if (!target) return;

  const res = await localArea.get(['bannedChannels', 'blockedLogs']);
  const bans = Array.isArray(res?.bannedChannels) ? res.bannedChannels : [];
  const logs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];

  const nextBans = bans.filter((ch) => normChannel(ch) !== target);
  const nextLogs = logs.filter((entry) => normChannel(entry?.channel) !== target);

  await localArea.set({ bannedChannels: nextBans, blockedLogs: nextLogs });
  setStatus(t('tag.statusUnblocked', { channel }));
  render();
}

async function render() {
  const res = await localArea.get(['blockedLogs', 'bannedChannels']);
  const allLogs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
  const bannedChannels = Array.isArray(res?.bannedChannels) ? res.bannedChannels : [];
  const bannedSet = new Set(bannedChannels.map(normChannel).filter(Boolean));

  const filteredLogs = tagKey
    ? allLogs.filter((entry) => normTag(entry?.tag) === tagKey)
    : allLogs;

  allRows = normalizeEntries(filteredLogs, bannedSet);
  renderRows();
}

function renderRows() {
  const query = normChannel(searchQuery);
  const banCount = allRows.filter((r) => r.action === 'ban').length;
  const ignoreCount = allRows.filter((r) => r.action === 'ignore').length;
  const rows = allRows.filter(
    (r) =>
      (typeMode === 'all' || r.action === typeMode) &&
      (!query || normChannel(r.channel).includes(query))
  );
  const filtering = query !== '' || typeMode !== 'all';

  metaEl.textContent = t('tag.meta', {
    total: allRows.length,
    bans: banCount,
    ignores: ignoreCount
  });
  if (filtering) {
    metaEl.textContent += ' · ' + t('tag.metaFiltered', { found: rows.length, total: allRows.length });
  }
  rowsEl.innerHTML = '';

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty';
    td.textContent = query
      ? t('tag.noSearchResults', { query: searchQuery.trim() })
      : filtering
        ? t('tag.noTypeResults')
        : t('tag.empty');
    tr.appendChild(td);
    rowsEl.appendChild(tr);
  } else {
    rows.forEach((entry, i) => {
      const tr = document.createElement('tr');

      const tdIdx = document.createElement('td');
      tdIdx.textContent = String(i + 1);

      const tdCh = document.createElement('td');
      tdCh.textContent = entry.channel;
      if (entry.action === 'ignore' && entry.hits > 1) {
        const hits = document.createElement('span');
        hits.style.color = '#adadb8';
        hits.textContent = ` (×${entry.hits})`;
        tdCh.appendChild(hits);
      }

      const tdBadge = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = entry.action === 'ban' ? 'badge-ban' : 'badge-ignore';
      badge.textContent = entry.action === 'ban' ? t('tag.badgeBan') : t('tag.badgeIgnore');
      tdBadge.appendChild(badge);

      const tdTag = document.createElement('td');
      const reason = entry.tag || (entry.action === 'ban' ? MANUAL_REASON : tagKey);
      if (i18n.isManualReason(reason)) {
        const manualBadge = document.createElement('span');
        manualBadge.className = 'badge-manual';
        manualBadge.textContent = t('tag.manualReason');
        tdTag.appendChild(manualBadge);
      } else {
        tdTag.textContent = reason || '—';
      }

      const tdDate = document.createElement('td');
      tdDate.textContent = formatDate(entry.blockedAt);

      const tdActions = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'row-actions';

      const select = document.createElement('select');
      select.className = 'mode-select';
      const optIgnore = document.createElement('option');
      optIgnore.value = 'ignore';
      optIgnore.textContent = t('tag.optionIgnore');
      const optBan = document.createElement('option');
      optBan.value = 'ban';
      optBan.textContent = t('tag.optionBan');
      select.append(optIgnore, optBan);
      select.value = entry.action;
      select.addEventListener('change', () => setChannelAction(entry.channel, entry.tag, select.value));

      const unbanBtn = document.createElement('button');
      unbanBtn.className = 'unban';
      unbanBtn.textContent = t('tag.unbanBtn');
      unbanBtn.addEventListener('click', () => unblockChannel(entry.channel));

      wrap.append(select, unbanBtn);
      tdActions.appendChild(wrap);

      tr.append(tdIdx, tdCh, tdBadge, tdTag, tdDate, tdActions);
      rowsEl.appendChild(tr);
    });
  }
}

clearIgnoreBtn.addEventListener('click', async () => {
  const res = await localArea.get(['blockedLogs']);
  const allLogs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];

  const remaining = allLogs.filter((entry) => {
    if (entry?.action === 'ban') return true;
    if (!tagKey) return false;
    return normTag(entry?.tag) !== tagKey;
  });

  await localArea.set({ blockedLogs: remaining });
  setStatus(t('tag.statusClearedIgnores'));
  render();
});

exportBtn.addEventListener('click', async () => {
  const res = await localArea.get(['blockedTagStats', 'bannedChannels', 'blockedLogs']);
  const backup = {
    exportedAt: new Date().toISOString(),
    bannedChannels: Array.isArray(res?.bannedChannels) ? res.bannedChannels : [],
    blockedTagStats: res?.blockedTagStats || {},
    banLogs: dedupeBanLogs(Array.isArray(res?.blockedLogs) ? res.blockedLogs : [])
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `twitch-tag-blocker-bans-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(t('tag.statusExported'));
});

importBtn.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;

  try {
    const parsed = JSON.parse(await file.text());
    const importedBans = Array.isArray(parsed?.bannedChannels) ? parsed.bannedChannels : [];
    const importedBanLogs = Array.isArray(parsed?.banLogs) ? parsed.banLogs : [];

    const current = await localArea.get(['bannedChannels', 'blockedLogs', 'blockedTagStats']);
    const mergedBans = new Set(
      (Array.isArray(current?.bannedChannels) ? current.bannedChannels : [])
        .map(normChannel)
        .filter(Boolean)
    );
    for (const ch of importedBans) {
      const clean = normChannel(ch);
      if (clean) mergedBans.add(clean);
    }

    const currentLogs = Array.isArray(current?.blockedLogs) ? current.blockedLogs : [];
    const mergedBanLogs = dedupeBanLogs([...importedBanLogs, ...currentLogs]);
    const ignoreLogs = currentLogs.filter((e) => e?.action !== 'ban').slice(0, 200);

    const payload = {
      bannedChannels: [...mergedBans],
      blockedLogs: [...mergedBanLogs, ...ignoreLogs]
    };

    if (parsed?.blockedTagStats && typeof parsed.blockedTagStats === 'object') {
      const mergedStats = normalizeTagStats(current?.blockedTagStats);
      const importedStats = normalizeTagStats(parsed.blockedTagStats);
      for (const [key, info] of Object.entries(importedStats)) {
        const prev = mergedStats[key];
        mergedStats[key] = {
          label: prev?.label || info.label,
          count: Math.max(Number(prev?.count) || 0, Number(info.count) || 0),
          mode: prev ? prev.mode : info.mode
        };
      }
      payload.blockedTagStats = mergedStats;
      payload.blockedTags = Object.keys(mergedStats);
    }

    await localArea.set(payload);
    setStatus(t('tag.statusImported', { count: importedBans.length }));
    render();
  } catch {
    setStatus(t('tag.statusImportError'), true);
  }
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  renderRows();
});

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) {
    searchInput.value = '';
    searchQuery = '';
    renderRows();
  }
});

typeSelect.addEventListener('change', () => {
  typeMode = typeSelect.value;
  renderRows();
});

extApi?.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    const next = i18n.normalizeLang(changes[i18n.STORAGE_KEY].newValue) || i18n.detectDefaultLang();
    if (next !== currentLang) {
      currentLang = next;
      applyLanguage();
      render();
    }
  }
  if (changes.blockedLogs || changes.bannedChannels) {
    render();
  }
});

(async () => {
  currentLang = await i18n.loadLang(localArea);
  applyLanguage();
  render();
})();
