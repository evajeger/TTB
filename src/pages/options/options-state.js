const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const ruleInput = document.getElementById('ruleInput');
const addRuleBtn = document.getElementById('addRuleBtn');
const ruleTypeSelect = document.getElementById('ruleTypeSelect');
const ruleList = document.getElementById('ruleList');
const ruleStatus = document.getElementById('ruleStatus');
const summaryEl = document.getElementById('summary');
const langSelect = document.getElementById('langSelect');
const notifyEnabled = document.getElementById('notifyEnabled');
const notifyIgnore = document.getElementById('notifyIgnore');
const notifyBan = document.getElementById('notifyBan');
const notifyBannedChannel = document.getElementById('notifyBannedChannel');
const autoNotInterested = document.getElementById('autoNotInterested');
const autoNotIgnore = document.getElementById('autoNotIgnore');
const autoNotBan = document.getElementById('autoNotBan');
let autoNotTargets = { ignore: true, ban: true };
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
let categoryMap = {};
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
    mutedTags: Array.isArray(raw?.mutedTags) ? raw.mutedTags.map(norm).filter(Boolean) : [],
    mutedCategories: Array.isArray(raw?.mutedCategories)
      ? raw.mutedCategories.map(norm).filter(Boolean)
      : []
  };
}

let notifySettings = normalizeNotify(null);

// Правила з увімкненим частковим збігом.
let partialTags = [];
let partialCategories = [];

async function savePartial(next) {
  partialTags = next;
  await storageArea.set({ partialTags: next });
  render();
}

async function savePartialCategories(next) {
  partialCategories = next;
  await storageArea.set({ partialCategories: next });
  render();
}

// Іконка дзвіночка будується через DOM, без innerHTML (Firefox вимагає уникати HTML-рядків).
function buildBellIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shapes = [
    ['path', { d: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9' }],
    ['path', { d: 'M13.7 21a2 2 0 0 1-3.4 0' }],
    ['line', { class: 'slash', x1: '3', y1: '3', x2: '21', y2: '21' }]
  ];
  for (const [tag, attrs] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    svg.appendChild(el);
  }
  return svg;
}

async function saveNotify(patch) {
  notifySettings = { ...notifySettings, ...patch };
  renderNotifyControls();
  await storageArea.set({ notifySettings });
  render();
}

function renderNotifyControls() {
  if (notifyEnabled) notifyEnabled.checked = notifySettings.enabled;
  if (notifyIgnore) {
    notifyIgnore.checked = notifySettings.ignore;
  }
  if (notifyBan) {
    notifyBan.checked = notifySettings.ban;
  }
  if (notifyBannedChannel) {
    notifyBannedChannel.checked = notifySettings.bannedChannel;
  }
  for (const control of [notifyIgnore, notifyBan, notifyBannedChannel]) {
    if (!control) continue;
    control.disabled = !notifySettings.enabled;
    control.closest('label')?.classList.toggle('disabled', control.disabled);
  }
}

notifyEnabled?.addEventListener('change', () => saveNotify({ enabled: notifyEnabled.checked }));
notifyIgnore?.addEventListener('change', () => saveNotify({ ignore: notifyIgnore.checked }));
notifyBan?.addEventListener('change', () => saveNotify({ ban: notifyBan.checked }));
notifyBannedChannel?.addEventListener('change', () => saveNotify({ bannedChannel: notifyBannedChannel.checked }));
autoNotInterested?.addEventListener('change', () => {
  storageArea.set({ autoNotInterested: autoNotInterested.checked });
  renderAutoNotTargets();
});
autoNotIgnore?.addEventListener('change', () => saveAutoNotTargets({ ignore: autoNotIgnore.checked }));
autoNotBan?.addEventListener('change', () => saveAutoNotTargets({ ban: autoNotBan.checked }));

function renderAutoNotTargets() {
  if (autoNotIgnore) autoNotIgnore.checked = autoNotTargets.ignore;
  if (autoNotBan) autoNotBan.checked = autoNotTargets.ban;
  const enabled = autoNotInterested?.checked === true;
  if (autoNotIgnore) autoNotIgnore.disabled = !enabled;
  if (autoNotBan) autoNotBan.disabled = !enabled;
}

function saveAutoNotTargets(patch) {
  autoNotTargets = { ...autoNotTargets, ...patch };
  return storageArea.set({ autoNotInterestedFor: autoNotTargets });
}

function initLangSelect() {
  if (!langSelect) return;
  langSelect.replaceChildren();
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

function normalizeCategoryMap(raw) {
  const map = {};
  if (!raw || typeof raw !== 'object') return map;
  for (const [rawKey, value] of Object.entries(raw)) {
    const key = norm(rawKey);
    if (!key) continue;
    map[key] = {
      label: String(value?.label || rawKey).trim().replace(/\s+/g, ' ') || key,
      mode: normMode(value?.mode),
      count: Math.max(Number(value?.count) || 0, 0)
    };
  }
  return map;
}

// Запис через фоновий скрипт: зміни не затираються, якщо інша вкладка пише одночасно.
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

async function updateTagStats(name, args) {
  const res = await txCall(name, args);
  if (res.ok && res.result) {
    tagMap = normalizeTagMap(res.result, null);
  }
  render();
}

async function updateCategoryRules(name, args) {
  const res = await txCall(name, args);
  if (!res.ok) {
    showRuleStatus(t('options.ruleSaveFailed'));
    console.warn('[TwitchTagBlocker] Failed to save category rule');
    return false;
  }
  categoryMap = normalizeCategoryMap(res.result);
  render();
  showRuleStatus('');
  return true;
}

function showRuleStatus(message, isError = true) {
  if (!ruleStatus) return;
  ruleStatus.textContent = message;
  ruleStatus.style.color = isError ? '#ff8787' : '#69db7c';
}

async function moveRuleType(key, from, to) {
  const res = await txCall('moveRuleType', { key, from, to });
  if (!res.ok) {
    showRuleStatus(t('options.ruleSaveFailed'));
    console.warn('[TwitchTagBlocker] Failed to change rule type');
    return false;
  }
  if (!res.result?.moved) {
    showRuleStatus(
      res.result?.reason === 'exists'
        ? t('options.ruleTypeConflict')
        : t('options.ruleSaveFailed')
    );
    return false;
  }

  tagMap = normalizeTagMap(res.result.stats, null);
  categoryMap = normalizeCategoryMap(res.result.categories);
  partialTags = Array.isArray(res.result.partialTags)
    ? res.result.partialTags.map(norm).filter(Boolean)
    : [];
  partialCategories = Array.isArray(res.result.partialCategories)
    ? res.result.partialCategories.map(norm).filter(Boolean)
    : [];
  notifySettings = normalizeNotify(res.result.notifySettings);
  showRuleStatus('', false);
  render();
  return true;
}

