const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const tagInput = document.getElementById('tagInput');
const addBtn = document.getElementById('addBtn');
const tagList = document.getElementById('tagList');
const categoryInput = document.getElementById('categoryInput');
const categoryAddBtn = document.getElementById('categoryAddBtn');
const categoryList = document.getElementById('categoryList');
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
    mutedTags: Array.isArray(raw?.mutedTags) ? raw.mutedTags.map(norm).filter(Boolean) : []
  };
}

let notifySettings = normalizeNotify(null);

// Теги з увімкненим частковим збігом.
let partialTags = [];

async function savePartial(next) {
  partialTags = next;
  await storageArea.set({ partialTags: next });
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
      mode: normMode(value?.mode)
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
    console.warn('[TwitchTagBlocker] Не вдалося зберегти правило категорії');
    return false;
  }
  categoryMap = normalizeCategoryMap(res.result);
  renderCategories();
  return true;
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
  tagList.replaceChildren();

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
      await updateTagStats('setTagMode', { key, label, mode: nextMode, onlyExisting: true });
    });

    const btn = document.createElement('button');
    btn.className = 'btn-remove';
    btn.textContent = '−';
    btn.title = t('options.removeTitle');
    btn.addEventListener('click', async () => {
      await updateTagStats('removeTag', { key });
      if (notifySettings.mutedTags.includes(key)) {
        await saveNotify({ mutedTags: notifySettings.mutedTags.filter((k) => k !== key) });
      }
      if (partialTags.includes(key)) {
        await savePartial(partialTags.filter((k) => k !== key));
      }
    });

    const muted = notifySettings.mutedTags.includes(key);
    const bellBtn = document.createElement('button');
    bellBtn.className = muted ? 'btn-bell muted' : 'btn-bell';
    bellBtn.replaceChildren(buildBellIcon());
    bellBtn.title = t(muted ? 'options.notifyTagOff' : 'options.notifyTagTitle');
    bellBtn.setAttribute('aria-label', bellBtn.title);
    bellBtn.setAttribute('aria-pressed', String(!muted));
    bellBtn.addEventListener('click', () => {
      const next = new Set(notifySettings.mutedTags);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveNotify({ mutedTags: [...next] });
    });

    const partialOn = partialTags.includes(key);
    const partialBtn = document.createElement('button');
    partialBtn.className = partialOn ? 'btn-partial on' : 'btn-partial';
    partialBtn.textContent = '~';
    partialBtn.title = t(partialOn ? 'options.partialOn' : 'options.partialOff');
    partialBtn.setAttribute('aria-pressed', String(partialOn));
    partialBtn.addEventListener('click', () => {
      const next = new Set(partialTags);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      savePartial([...next]);
    });

    const parts = [link, select, bellBtn, partialBtn, btn];
    if (partialOn && key.length < 4) {
      // Значок: підказка при наведенні, а клік показує текст (зручно на телефоні).
      const shortMsg = t('options.partialShort');
      const warn = document.createElement('span');
      warn.className = 'partial-warn';
      warn.textContent = '⚠';
      warn.title = shortMsg;
      warn.setAttribute('role', 'button');
      warn.setAttribute('tabindex', '0');
      warn.setAttribute('aria-label', shortMsg);
      warn.style.cursor = 'pointer';
      const msgEl = document.createElement('span');
      msgEl.className = 'partial-warn-text';
      msgEl.textContent = shortMsg;
      msgEl.style.display = 'none';
      const toggleMsg = () => {
        msgEl.style.display = msgEl.style.display === 'none' ? '' : 'none';
      };
      warn.addEventListener('click', toggleMsg);
      warn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleMsg();
        }
      });
      // Ставимо значок одразу після тегу, поруч із кількістю заблокованих.
      parts.splice(1, 0, warn, msgEl);
      li.classList.add('has-warn');
    }
    li.append(...parts);
    tagList.appendChild(li);
  });
  renderCategories();
}

function renderCategories() {
  if (!categoryList) return;
  categoryList.replaceChildren();
  const entries = Object.entries(categoryMap).sort((a, b) =>
    (a[1]?.label || a[0]).localeCompare(b[1]?.label || b[0], currentLang)
  );

  for (const [key, rule] of entries) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'tag-link';
    label.textContent = rule.label || key;

    const select = document.createElement('select');
    select.className = 'mode-select';
    select.title = t('options.categoryModeTitle');
    const optIgnore = document.createElement('option');
    optIgnore.value = 'ignore';
    optIgnore.textContent = t('options.modeIgnore');
    const optBan = document.createElement('option');
    optBan.value = 'ban';
    optBan.textContent = t('options.modeBan');
    select.append(optIgnore, optBan);
    select.value = normMode(rule.mode);
    select.addEventListener('change', async () => {
      const nextMode = normMode(select.value);
      if (!await updateCategoryRules('setCategoryRule', {
        key,
        label: rule.label,
        mode: nextMode,
        onlyExisting: true
      })) {
        select.value = normMode(rule.mode);
      }
    });

    const remove = document.createElement('button');
    remove.className = 'btn-remove';
    remove.textContent = '−';
    remove.title = t('options.removeCategoryTitle');
    remove.addEventListener('click', () => updateCategoryRules('removeCategoryRule', { key }));

    li.append(label, select, remove);
    categoryList.appendChild(li);
  }
}

async function handleAdd() {
  const raw = String(tagInput.value || '').trim().replace(/\s+/g, ' ');
  const key = norm(raw);
  if (!key) return;
  await updateTagStats('addTag', { label: raw });
  tagInput.value = '';
  tagInput.focus();
}

addBtn.addEventListener('click', handleAdd);
tagInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleAdd();
});

async function handleAddCategory() {
  const label = String(categoryInput?.value || '').trim().replace(/\s+/g, ' ');
  const key = norm(label);
  if (!key) return;
  if (await updateCategoryRules('setCategoryRule', { key, label, mode: 'ignore', onlyNew: true })) {
    categoryInput.value = '';
  }
  categoryInput.focus();
}

categoryAddBtn?.addEventListener('click', handleAddCategory);
categoryInput?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') handleAddCategory();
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
  if (changes.partialTags) {
    partialTags = Array.isArray(changes.partialTags.newValue)
      ? changes.partialTags.newValue.map(norm).filter(Boolean)
      : [];
    render();
  }
  if (changes.blockedTagStats?.newValue) {
    tagMap = normalizeTagMap(changes.blockedTagStats.newValue, null);
    render();
  }
  if (changes.blockedCategories) {
    categoryMap = normalizeCategoryMap(changes.blockedCategories.newValue);
    renderCategories();
  }
});

(async () => {
  currentLang = await i18n.loadLang(storageArea);
  initLangSelect();
  applyLanguage();
  const res = await storageArea.get([
    'blockedTagStats',
    'blockedTags',
    'blockedCategories',
    'notifySettings',
    'autoNotInterested',
    'autoNotInterestedFor'
  ]);
  tagMap = normalizeTagMap(res?.blockedTagStats, res?.blockedTags);
  categoryMap = normalizeCategoryMap(res?.blockedCategories);
  notifySettings = normalizeNotify(res?.notifySettings);
  // Прибираємо з налаштувань сповіщень теги, яких уже немає (їх могли видалити в іншій вкладці).
  const knownTags = new Set(Object.keys(tagMap));
  const prunedMuted = notifySettings.mutedTags.filter((k) => knownTags.has(k));
  if (prunedMuted.length !== notifySettings.mutedTags.length) {
    notifySettings = { ...notifySettings, mutedTags: prunedMuted };
    await storageArea.set({ notifySettings });
  }
  if (autoNotInterested) autoNotInterested.checked = res?.autoNotInterested === true;
  autoNotTargets = {
    ignore: res?.autoNotInterestedFor?.ignore !== false,
    ban: res?.autoNotInterestedFor?.ban !== false
  };
  renderAutoNotTargets();
  const partialRes = await storageArea.get(['partialTags']);
  partialTags = Array.isArray(partialRes?.partialTags) ? partialRes.partialTags.map(norm).filter(Boolean) : [];
  renderNotifyControls();
  render();
})();
