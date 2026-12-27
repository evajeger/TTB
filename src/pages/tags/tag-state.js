const extApi = globalThis.browser ?? globalThis.chrome;
const localArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const params = new URLSearchParams(location.search);
const categoryKey = String(params.get('category') || '').trim().toLocaleLowerCase('uk');
const isCategoryView = Boolean(categoryKey);
const tagKey = isCategoryView ? '' : String(params.get('tag') || '').trim().toLocaleLowerCase('uk');

const titleEl = document.getElementById('title');
const categoryTotalEl = document.getElementById('categoryTotal');
const viewNoticeEl = document.getElementById('viewNotice');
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
let categoryCount = 0;

const t = (key, vars) => i18n.t(currentLang, key, vars);

function applyLanguage() {
  document.title = t('tag.pageTitle');
  i18n.applyDom(currentLang);
  titleEl.textContent = isCategoryView
    ? t('tag.titleCategory', { category: categoryKey })
    : tagKey
      ? t('tag.titleTag', { tag: tagKey })
      : t('tag.titleAll');
  clearIgnoreBtn.textContent = tagKey ? t('tag.clearTagIgnores') : t('tag.clearAllIgnores');
  clearIgnoreBtn.hidden = isCategoryView;
  categoryTotalEl.hidden = !isCategoryView;
  viewNoticeEl.hidden = !isCategoryView;
  const manualOption = typeSelect.querySelector('option[value="manual"]');
  if (manualOption) manualOption.hidden = isCategoryView;
  if (isCategoryView) viewNoticeEl.textContent = t('tag.categoryDetailsNotice');
  exportBtn.hidden = isCategoryView;
  importBtn.hidden = isCategoryView;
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
  if (!tagKey && !isCategoryView) {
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

