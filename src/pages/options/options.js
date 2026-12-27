async function handleAddRule() {
  const raw = String(ruleInput.value || '').trim().replace(/\s+/g, ' ');
  const key = norm(raw);
  if (!key) return;
  if (ruleTypeSelect.value === 'category') {
    if (!await updateCategoryRules('setCategoryRule', { key, label: raw, mode: 'ignore', onlyNew: true })) {
      return;
    }
  } else {
    await updateTagStats('addTag', { label: raw });
  }
  ruleInput.value = '';
  ruleInput.focus();
}

addRuleBtn.addEventListener('click', handleAddRule);
ruleInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') handleAddRule();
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
  if (changes.partialCategories) {
    partialCategories = Array.isArray(changes.partialCategories.newValue)
      ? changes.partialCategories.newValue.map(norm).filter(Boolean)
      : [];
    render();
  }
  if (changes.blockedTagStats?.newValue) {
    tagMap = normalizeTagMap(changes.blockedTagStats.newValue, null);
    render();
  }
  if (changes.blockedCategories) {
    categoryMap = normalizeCategoryMap(changes.blockedCategories.newValue);
    render();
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
  const categoryCountRes = await txCall('syncCategoryCounts', {});
  if (!categoryCountRes.ok) {
    console.warn('[TwitchTagBlocker] Failed to synchronize category counts');
  }
  tagMap = normalizeTagMap(res?.blockedTagStats, res?.blockedTags);
  categoryMap = normalizeCategoryMap(
    categoryCountRes.ok ? categoryCountRes.result : res?.blockedCategories
  );
  notifySettings = normalizeNotify(res?.notifySettings);
  // Прибираємо з налаштувань сповіщень теги, яких уже немає (їх могли видалити в іншій вкладці).
  const knownTags = new Set(Object.keys(tagMap));
  const knownCategories = new Set(Object.keys(categoryMap));
  const prunedMutedTags = notifySettings.mutedTags.filter((key) => knownTags.has(key));
  const prunedMutedCategories = notifySettings.mutedCategories.filter((key) => knownCategories.has(key));
  if (
    prunedMutedTags.length !== notifySettings.mutedTags.length ||
    prunedMutedCategories.length !== notifySettings.mutedCategories.length
  ) {
    notifySettings = {
      ...notifySettings,
      mutedTags: prunedMutedTags,
      mutedCategories: prunedMutedCategories
    };
    await storageArea.set({ notifySettings });
  }
  if (autoNotInterested) autoNotInterested.checked = res?.autoNotInterested === true;
  autoNotTargets = {
    ignore: res?.autoNotInterestedFor?.ignore !== false,
    ban: res?.autoNotInterestedFor?.ban !== false
  };
  renderAutoNotTargets();
  const partialRes = await storageArea.get(['partialTags', 'partialCategories']);
  partialTags = Array.isArray(partialRes?.partialTags) ? partialRes.partialTags.map(norm).filter(Boolean) : [];
  partialCategories = Array.isArray(partialRes?.partialCategories)
    ? partialRes.partialCategories.map(norm).filter(Boolean)
    : [];
  renderNotifyControls();
  render();
})();
