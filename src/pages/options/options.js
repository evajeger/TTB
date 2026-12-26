const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const tagInput = document.getElementById('tagInput');
const addBtn = document.getElementById('addBtn');
const tagList = document.getElementById('tagList');
const summaryEl = document.getElementById('summary');
const langSelect = document.getElementById('langSelect');
const notifyEnabled = document.getElementById('notifyEnabled');
const notifyIgnore = document.getElementById('notifyIgnore');
const notifyBan = document.getElementById('notifyBan');
const notifyBannedChannel = document.getElementById('notifyBannedChannel');
const autoNotInterested = document.getElementById('autoNotInterested');
const notifyToggle = document.getElementById('notifyToggle');
const notifyBox = document.getElementById('notifyBox');
const notifyWrap = document.querySelector('.notify-wrap');

notifyToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = notifyBox.classList.toggle('open');
  notifyToggle.setAttribute('aria-expanded', String(open));
});

document.addEventListener('click', (e) => {
  if (notifyBox?.classList.contains('open') && !notifyWrap.contains(e.target)) {
    notifyBox.classList.remove('open');
    notifyToggle.setAttribute('aria-expanded', 'false');
  }
});

let tagMap = {};
let currentLang = i18n.detectDefaultLang();

const t = (key, vars) => i18n.t(currentLang, key, vars);
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
const normMode = (m) => (m === 'ban' ? 'ban' : 'ignore');

function normalizeNotify(raw) {
  return {
    enabled: raw?.enabled !== false,
    ignore: raw?.ignore !== false,
    ban: raw?.ban !== false,
    bannedChannel: raw?.bannedChannel !== false,
    mutedTags: Array.isArray(raw?.mutedTags) ? raw.mutedTags.map(norm).filter(Boolean) : []
  };
}

let notifySettings = normalizeNotify(null);

const BELL_ICON_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
  '<path d="M13.7 21a2 2 0 0 1-3.4 0"></path>' +
  '<line class="slash" x1="3" y1="3" x2="21" y2="21"></line>' +
  '</svg>';

async function saveNotify(patch) {
  notifySettings = { ...notifySettings, ...patch };
  await storageArea.set({ notifySettings });
  renderNotifyControls();
  render();
}

function renderNotifyControls() {
  if (!notifyEnabled) return;
  notifyEnabled.checked = notifySettings.enabled;
  notifyIgnore.checked = notifySettings.ignore;
  notifyBan.checked = notifySettings.ban;
  notifyBannedChannel.checked = notifySettings.bannedChannel;
}

notifyEnabled?.addEventListener('change', () => saveNotify({ enabled: notifyEnabled.checked }));
notifyIgnore?.addEventListener('change', () => saveNotify({ ignore: notifyIgnore.checked }));
notifyBan?.addEventListener('change', () => saveNotify({ ban: notifyBan.checked }));
notifyBannedChannel?.addEventListener('change', () => saveNotify({ bannedChannel: notifyBannedChannel.checked }));
autoNotInterested?.addEventListener('change', () => storageArea.set({ autoNotInterested: autoNotInterested.checked }));

function initLangSelect() {
  if (!langSelect) return;
  langSelect.innerHTML = '';
  for (const item of i18n.getAvailableLanguages()) {
    const opt = document.createElement('option');
    opt.value = item.code;
    opt.textContent = item.name;
    langSelect.appendChild(opt);
  }
  langSelect.value = currentLang;
}

function applyLanguage() {
  document.title = t('options.pageTitle');
  i18n.applyDom(currentLang);
  if (langSelect) langSelect.value = currentLang;
}

function normalizeTagMap(rawStats, rawTags) {
  const map = {};
  if (rawStats && typeof rawStats === 'object') {
    for (const [k, v] of Object.entries(rawStats)) {
      const key = norm(k);
      if (!key) continue;
      map[key] = {
        label: v?.label || key,
        count: Math.max(Number(map[key]?.count) || 0, Number(v?.count) || 0),
        mode: normMode(v?.mode)
      };
    }
  }
  if (!Object.keys(map).length && Array.isArray(rawTags)) {
    for (const t of rawTags) {
      const key = norm(t);
      if (key && !map[key]) {
        map[key] = { label: key, count: 0, mode: 'ignore' };
      }
    }
  }
  return map;
}

async function updateTagStats(mutator) {
  const res = await storageArea.get(['blockedTagStats', 'blockedTags']);
  const latest = normalizeTagMap(res?.blockedTagStats, res?.blockedTags);
  const changed = mutator(latest);
  tagMap = latest;
  if (changed !== false) {
    await storageArea.set({
      blockedTagStats: tagMap,
      blockedTags: Object.keys(tagMap)
    });
  }
  render();
}

function render() {
  const entries = Object.entries(tagMap).sort(
    (a, b) => (Number(b[1]?.count) || 0) - (Number(a[1]?.count) || 0)
  );
  let totalBanned = 0;
  let totalIgnored = 0;
  for (const [, v] of entries) {
    const count = Number(v?.count) || 0;
    if (normMode(v?.mode) === 'ban') {
      totalBanned += count;
    } else {
      totalIgnored += count;
    }
  }

  if (summaryEl) {
    summaryEl.textContent = t('options.summary', {
      total: entries.length,
      banned: totalBanned,
      ignored: totalIgnored
    });
  }
  tagList.innerHTML = '';

  entries.forEach(([key, info], idx) => {
    const count = Number(info?.count) || 0;
    const label = info?.label || key;
    const mode = normMode(info?.mode);

    const li = document.createElement('li');

    const link = document.createElement('a');
    link.className = 'tag-link';
    link.href = `../tags/tag.html?tag=${encodeURIComponent(key)}`;

    const titleSpan = document.createElement('span');
    titleSpan.textContent = `${idx + 1}. ${label}`;

    const pillSpan = document.createElement('span');
    pillSpan.className = 'count-pill';
    pillSpan.textContent = String(count);

    link.append(titleSpan, pillSpan);

    const select = document.createElement('select');
    select.className = 'mode-select';
    select.title = t('options.modeTitle');
    const optIgnore = document.createElement('option');
    optIgnore.value = 'ignore';
    optIgnore.textContent = t('options.modeIgnore');
    const optBan = document.createElement('option');
    optBan.value = 'ban';
    optBan.textContent = t('options.modeBan');
    select.append(optIgnore, optBan);
    select.value = mode;
    select.addEventListener('change', async () => {
      const nextMode = normMode(select.value);
      await updateTagStats((latest) => {
        if (!latest[key]) return false;
        latest[key] = {
          ...latest[key],
          label: latest[key].label || label,
          mode: nextMode
        };
      });
    });

    const btn = document.createElement('button');
    btn.className = 'btn-remove';
    btn.textContent = '−';
    btn.title = t('options.removeTitle');
    btn.addEventListener('click', async () => {
      await updateTagStats((latest) => {
        if (!latest[key]) return false;
        delete latest[key];
      });
    });

    const muted = notifySettings.mutedTags.includes(key);
    const bellBtn = document.createElement('button');
    bellBtn.className = muted ? 'btn-bell muted' : 'btn-bell';
    bellBtn.innerHTML = BELL_ICON_SVG;
    bellBtn.title = t(muted ? 'options.notifyTagOff' : 'options.notifyTagTitle');
    bellBtn.setAttribute('aria-label', bellBtn.title);
    bellBtn.setAttribute('aria-pressed', String(!muted));
    bellBtn.addEventListener('click', () => {
      const next = new Set(notifySettings.mutedTags);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveNotify({ mutedTags: [...next] });
    });

    li.append(link, select, bellBtn, btn);
    tagList.appendChild(li);
  });
}

async function handleAdd() {
  const raw = String(tagInput.value || '').trim().replace(/\s+/g, ' ');
  const key = norm(raw);
  if (!key) return;
  await updateTagStats((latest) => {
    if (latest[key]) return false;
    latest[key] = { label: raw || key, count: 0, mode: 'ignore' };
  });
  tagInput.value = '';
  tagInput.focus();
}

addBtn.addEventListener('click', handleAdd);
tagInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleAdd();
});

langSelect?.addEventListener('change', async () => {
  currentLang = await i18n.saveLang(storageArea, langSelect.value);
  applyLanguage();
  render();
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
  if (changes.notifySettings) {
    notifySettings = normalizeNotify(changes.notifySettings.newValue);
    renderNotifyControls();
  }
  if (changes.autoNotInterested && autoNotInterested) {
    autoNotInterested.checked = changes.autoNotInterested.newValue === true;
  }
  if (changes.blockedTagStats?.newValue) {
    tagMap = normalizeTagMap(changes.blockedTagStats.newValue, null);
    render();
  }
});

(async () => {
  currentLang = await i18n.loadLang(storageArea);
  initLangSelect();
  applyLanguage();
  const res = await storageArea.get(['blockedTagStats', 'blockedTags', 'notifySettings', 'autoNotInterested']);
  tagMap = normalizeTagMap(res?.blockedTagStats, res?.blockedTags);
  notifySettings = normalizeNotify(res?.notifySettings);
  if (autoNotInterested) autoNotInterested.checked = res?.autoNotInterested === true;
  renderNotifyControls();
  render();
})();
