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
  if (changes.blockedLogs || changes.bannedChannels || changes.blockedCategories) {
    render();
  }
});

(async () => {
  currentLang = await i18n.loadLang(localArea);
  applyLanguage();
  render();
})();
