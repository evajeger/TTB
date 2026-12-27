async function loadInitial() {
  currentLang = await i18n.loadLang(localArea);
  const { stats, bans, categories } = await readStorageLocal();
  tagMap = stats;
  bannedChannels = bans;
  categoryMap = categories;
  for (const channel of bannedChannels) seenSessionBlocks.add(`ban::${channel}`);
  const notifyRes = await areaGet(localArea, ['notifySettings']);
  notifySettings = normalizeNotifySettings(notifyRes?.notifySettings);
  const autoRes = await areaGet(localArea, ['autoNotInterested']);
  autoNotInterestedEnabled = autoRes?.autoNotInterested === true;
  const autoTargetsRes = await areaGet(localArea, ['autoNotInterestedFor']);
  autoNotInterestedFor = normalizeAutoNotTargets(autoTargetsRes?.autoNotInterestedFor);
  const partialRes = await areaGet(localArea, ['partialTags', 'partialCategories']);
  partialTagSet = new Set(
    Array.isArray(partialRes?.partialTags) ? partialRes.partialTags.map(normalizeTagKey).filter(Boolean) : []
  );
  partialCategorySet = new Set(
    Array.isArray(partialRes?.partialCategories)
      ? partialRes.partialCategories.map(normalizeTagKey).filter(Boolean)
      : []
  );
  filterStreams();
}

loadInitial();
waitForPageReady();

document.addEventListener(
  'contextmenu',
  (event) => {
    lastContextTag = extractTagFromTarget(event.target);
    lastContextChannel = extractChannelFromTarget(event.target);

    if (!lastContextTag) {
      const selected = String(window.getSelection?.()?.toString() || '')
        .trim()
        .replace(/\s+/g, ' ');
      const key = normalizeTagKey(selected);
      if (key) {
        lastContextTag = { key, label: selected };
      }
    }
  },
  true
);

extApi?.runtime?.onMessage?.addListener((message) => {
  if (message?.type === 'TTB_CONTEXT_TAG_ACTION') {
    let targetTag = lastContextTag;
    if (!targetTag && message.selectionText) {
      const selected = String(message.selectionText).trim().replace(/\s+/g, ' ');
      const key = normalizeTagKey(selected);
      if (key) {
        targetTag = { key, label: selected };
      }
    }

    applyTagRuleFromContext(targetTag, message.action);
    return;
  }

  if (message?.type === 'TTB_CONTEXT_BAN_CHANNEL') {
    const channel =
      lastContextChannel ||
      extractChannelFromHref(message.linkUrl) ||
      String(message.selectionText || '').trim().replace(/^@/, '') ||
      extractChannelFromHref(location.href);

    applyChannelBanFromContext(channel);
  }
});

function scheduleFilter() {
  if (filterTimer) return;
  filterTimer = setTimeout(() => {
    filterTimer = null;
    filterStreams();
  }, 180);
}

const observer = new MutationObserver(() => {
  syncCategoryNotice();
  scheduleFilter();
});
window.addEventListener('popstate', syncCategoryNotice);
if (document.body) {
  observer.observe(document.body, { childList: true, subtree: true });
}

extApi?.storage?.onChanged?.addListener(async (changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    currentLang = i18n.normalizeLang(changes[i18n.STORAGE_KEY].newValue) || i18n.detectDefaultLang();
    refreshHiddenNotices();
    syncCategoryNotice();
  }
  if (changes.notifySettings) {
    notifySettings = normalizeNotifySettings(changes.notifySettings.newValue);
  }
  if (changes.autoNotInterested) {
    autoNotInterestedEnabled = changes.autoNotInterested.newValue === true;
    refreshHiddenNotices();
    if (autoNotInterestedEnabled) catchUpNotInterested();
  }
  if (changes.autoNotInterestedFor) {
    autoNotInterestedFor = normalizeAutoNotTargets(changes.autoNotInterestedFor.newValue);
    refreshHiddenNotices();
    if (autoNotInterestedEnabled) catchUpNotInterested();
  }
  if (changes.partialTags) {
    partialTagSet = new Set(
      Array.isArray(changes.partialTags.newValue) ? changes.partialTags.newValue.map(normalizeTagKey).filter(Boolean) : []
    );
    refreshAfterPartialChange();
  }
  if (changes.partialCategories) {
    partialCategorySet = new Set(
      Array.isArray(changes.partialCategories.newValue)
        ? changes.partialCategories.newValue.map(normalizeTagKey).filter(Boolean)
        : []
    );
    refreshAfterPartialChange();
  }
  if (changes.blockedCategories) {
    categoryMap = normalizeCategoryMap(changes.blockedCategories.newValue);
    for (const key of Object.keys(pendingCategoryIncrements)) {
      if (!categoryMap[key]) delete pendingCategoryIncrements[key];
    }
    reconcileHiddenCards();
    filterStreams();
  }
  if (!changes.blockedTagStats && !changes.bannedChannels && !changes.blockedTags) return;
  const { stats, bans, categories } = await readStorageLocal();

  for (const ch of [...pendingBans]) {
    if (!bans.has(ch)) pendingBans.delete(ch);
  }
  for (const key of [...seenSessionBlocks]) {
    if (key.startsWith('ban::')) {
      const ch = key.slice(5);
      if (!bans.has(ch)) seenSessionBlocks.delete(key);
    }
  }
  for (const tagKey of Object.keys(pendingIncrements)) {
    if (!stats[tagKey]) delete pendingIncrements[tagKey];
  }

  tagMap = stats;
  bannedChannels = bans;
  categoryMap = categories;
  refreshHiddenNotices();
  reconcileHiddenCards();
  filterStreams();
});
