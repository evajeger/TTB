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

// Підпис кнопки очищення залежить від фільтра типу і від того, чи вибрано тег.
function clearLabel(scoped) {
  const keys = scoped
    ? { all: 'tag.clearWholeTag', ban: 'tag.clearTagBans', ignore: 'tag.clearTagIgnores', manual: 'tag.clearManualBans' }
    : { all: 'tag.clearWholeList', ban: 'tag.clearAllBans', ignore: 'tag.clearAllIgnores', manual: 'tag.clearManualBans' };
  return t(keys[typeMode] || keys.all);
}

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

function dedupeBanLogs(logs, preserveCategorySources = false) {
  const byChannel = new Map();
  for (const entry of logs) {
    if (entry?.action !== 'ban') continue;
    const chKey = normChannel(entry?.channel);
    if (!chKey) continue;
    const ts = Number(entry?.blockedAt) || 0;
    const logKey = preserveCategorySources && entry?.source === 'category'
      ? `category::${chKey}`
      : chKey;
    const prev = byChannel.get(logKey);
    if (!prev || ts >= (Number(prev.blockedAt) || 0)) {
      byChannel.set(logKey, {
        channel: String(entry.channel || chKey).trim(),
        tag: normTag(entry?.tag) || prev?.tag || '',
        action: 'ban',
        blockedAt: ts || Date.now(),
        hits: 1,
        ...(entry?.source === 'category' ? { source: 'category' } : {})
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

// Запис через фоновий скрипт: операції виконуються по одній, тож зміни з різних вкладок не затираються.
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

async function setChannelAction(channel, entryTag, nextAction) {
  const target = normChannel(channel);
  if (!target) return;
  const action = nextAction === 'ban' ? 'ban' : 'ignore';
  const effectiveTag = normTag(entryTag) || tagKey || '';

  const res = await txCall('setChannelMode', { channel, entryTag: effectiveTag, mode: action });
  if (!res.ok) {
    setStatus(t('toast.channelSaveFailed'), true);
    return;
  }
  setStatus(t(action === 'ban' ? 'tag.statusSetBan' : 'tag.statusSetIgnore', { channel }));
  render();
}

async function unblockChannel(channel) {
  const target = normChannel(channel);
  if (!target) return;
  const res = await txCall('unbanChannel', { channel });
  if (!res.ok) {
    setStatus(t('toast.channelSaveFailed'), true);
    return;
  }
  setStatus(t('tag.statusUnblocked', { channel }));
  render();
}

async function render() {
  const res = await localArea.get(['blockedLogs', 'bannedChannels']);
  updateClearButton();
  const allLogs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
  const bannedChannels = Array.isArray(res?.bannedChannels) ? res.bannedChannels : [];
  const bannedSet = new Set(bannedChannels.map(normChannel).filter(Boolean));

  const filteredLogs = tagKey
    ? allLogs.filter((entry) => normTag(entry?.tag) === tagKey)
    : allLogs;

  allRows = normalizeEntries(filteredLogs, bannedSet);
  renderRows();
}

// «Вручну» — це бани, які користувач заблокував сам, а не через рішення тегу.
// Для них у журналі тег дорівнює MANUAL_REASON (або такого тегу немає взагалі).
function matchesType(r) {
  if (typeMode === 'all') return true;
  if (typeMode === 'manual') return r.action === 'ban' && i18n.isManualReason(r.tag);
  return r.action === typeMode;
}

function renderRows() {
  const query = normChannel(searchQuery);
  const banCount = allRows.filter((r) => r.action === 'ban').length;
  const ignoreCount = allRows.filter((r) => r.action === 'ignore').length;
  const rows = allRows.filter(
    (r) =>
      matchesType(r) &&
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
  rowsEl.replaceChildren();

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

function updateClearButton() {
  clearIgnoreBtn.textContent = clearLabel(Boolean(tagKey));
  // На сторінці тегу ручні бани не належать тегу, тому кнопка там неактивна.
  clearIgnoreBtn.disabled = Boolean(tagKey) && typeMode === 'manual';
}

clearIgnoreBtn.addEventListener('click', async () => {
  const label = clearIgnoreBtn.textContent;
  if (!window.confirm(t('tag.clearConfirm', { label }))) return;
  const res = await txCall('clearScope', { tagKey: tagKey || null, type: typeMode });
  if (!res.ok) {
    setStatus(t('toast.channelSaveFailed'), true);
    return;
  }
  setStatus(t('tag.statusClearedIgnores'));
  render();
});

exportBtn.addEventListener('click', async () => {
  const res = await localArea.get(['blockedTagStats', 'bannedChannels', 'blockedLogs', 'blockedCategories']);
  const backup = {
    exportedAt: new Date().toISOString(),
    bannedChannels: Array.isArray(res?.bannedChannels) ? res.bannedChannels : [],
    blockedTagStats: res?.blockedTagStats || {},
    blockedCategories: res?.blockedCategories || {},
    banLogs: dedupeBanLogs(Array.isArray(res?.blockedLogs) ? res.blockedLogs : [], true)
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
    const res = await txCall('importBackup', { parsed });
    if (!res.ok) throw new Error('import failed');
    setStatus(t('tag.statusImported', { count: res.result }));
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
  updateClearButton();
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
