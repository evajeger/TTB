const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;

const tagInput = document.getElementById('tagInput');
const addBtn = document.getElementById('addBtn');
const tagList = document.getElementById('tagList');
const summaryEl = document.getElementById('summary');

let tagMap = {};

const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
const normMode = (m) => (m === 'ban' ? 'ban' : 'ignore');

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
    summaryEl.textContent = `Тегів: ${entries.length} · Заблоковано всього: ${totalBanned} · Проігноровано: ${totalIgnored}`;
  }
  tagList.innerHTML = '';

  entries.forEach(([key, info], idx) => {
    const count = Number(info?.count) || 0;
    const label = info?.label || key;
    const mode = normMode(info?.mode);

    const li = document.createElement('li');

    const link = document.createElement('a');
    link.className = 'tag-link';
    link.href = `tag.html?tag=${encodeURIComponent(key)}`;

    const titleSpan = document.createElement('span');
    titleSpan.textContent = `${idx + 1}. ${label}`;

    const pillSpan = document.createElement('span');
    pillSpan.className = 'count-pill';
    pillSpan.textContent = String(count);

    link.append(titleSpan, pillSpan);

    const select = document.createElement('select');
    select.className = 'mode-select';
    select.title = 'Дія для цього тегу';
    select.innerHTML = `
      <option value="ignore">Ігнор</option>
      <option value="ban">Бан (локально)</option>
    `;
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
    btn.title = 'Видалити тег';
    btn.addEventListener('click', async () => {
      await updateTagStats((latest) => {
        if (!latest[key]) return false;
        delete latest[key];
      });
    });

    li.append(link, select, btn);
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

extApi?.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes.blockedTagStats?.newValue) {
    tagMap = normalizeTagMap(changes.blockedTagStats.newValue, null);
    render();
  }
});

storageArea.get(['blockedTagStats', 'blockedTags']).then((res) => {
  tagMap = normalizeTagMap(res?.blockedTagStats, res?.blockedTags);
  render();
});
