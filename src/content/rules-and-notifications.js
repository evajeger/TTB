const AUTO_TOAST_INTERVAL_MS = 2500;
const AUTO_TOAST_LIFETIME_MS = 4000;
const AUTO_TOAST_MAX_VISIBLE = 3;
const AUTO_TOAST_MAX_QUEUE = 10;
const autoToastQueue = [];
let autoToastOverflow = 0;
let autoToastTicker = null;

function showStackedToast(message) {
  let stack = document.getElementById('ttb-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'ttb-toast-stack';
    stack.style.cssText = [
      'position: fixed',
      'bottom: 20px',
      'right: 20px',
      'z-index: 2147483647',
      'display: flex',
      'flex-direction: column',
      'align-items: flex-end',
      'gap: 8px',
      'pointer-events: none'
    ].join(';');
    (document.body || document.documentElement).appendChild(stack);
  }

  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = [
    'background: #1f1f23',
    'color: #efeff1',
    'border: 1px solid #9147ff',
    'border-radius: 8px',
    'padding: 10px 14px',
    'font-family: system-ui, sans-serif',
    'font-size: 13px',
    'font-weight: 500',
    'max-width: 360px',
    'box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45)',
    'transition: opacity 0.4s'
  ].join(';');
  stack.appendChild(el);

  while (stack.children.length > AUTO_TOAST_MAX_VISIBLE) stack.firstElementChild.remove();

  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 400);
  }, AUTO_TOAST_LIFETIME_MS);
}

function tickAutoToasts() {
  if (autoToastQueue.length) {
    const item = autoToastQueue.shift();
    showStackedToast(item.count > 1 ? `${item.text} ×${item.count}` : item.text);
  } else if (autoToastOverflow > 0) {
    showStackedToast(t('toast.autoMore', { count: autoToastOverflow }));
    autoToastOverflow = 0;
  } else {
    clearInterval(autoToastTicker);
    autoToastTicker = null;
  }
}

function notifyAutoBlock(type, tagKey, message, ruleType = 'tag') {
  if (!shouldNotify(type, tagKey, ruleType)) return;
  const last = autoToastQueue[autoToastQueue.length - 1];
  if (last && last.text === message) {
    last.count += 1;
    return;
  }
  if (autoToastQueue.length >= AUTO_TOAST_MAX_QUEUE) {
    autoToastOverflow += 1;
    return;
  }
  autoToastQueue.push({ text: message, count: 1 });
  if (!autoToastTicker) {
    tickAutoToasts();
    autoToastTicker = setInterval(tickAutoToasts, AUTO_TOAST_INTERVAL_MS);
  }
}

function applyIgnoreAction(card, channel, matchedKey) {
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ignore';
  hideCard(card);

  pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
  pendingLogs.push({
    channel: channel || 'невідомий канал',
    tag: matchedKey,
    action: 'ignore',
    blockedAt: Date.now()
  });
  notifyAutoBlock(
    'ignore',
    matchedKey,
    t('toast.autoIgnored', {
      channel: channel || 'невідомий канал',
      tag: tagMap[matchedKey]?.label || matchedKey
    })
  );
}

function applyLocalBanAction(card, channel, matchedKey) {
  card.dataset.tagBlockedKey = matchedKey;
  card.dataset.tagBlockedAction = 'ban';
  delete card.dataset.tagBlockedSource;
  hideCard(card);

  const cleanChannel = normalizeChannel(channel);
  if (!cleanChannel) {
    pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
    return;
  }

  const sessionKey = `ban::${cleanChannel}`;

  if (!bannedChannels.has(cleanChannel) && !pendingBans.has(cleanChannel)) {
    pendingBans.add(cleanChannel);
    bannedChannels.add(cleanChannel);
    pendingIncrements[matchedKey] = (pendingIncrements[matchedKey] || 0) + 1;
  }

  if (!seenSessionBlocks.has(sessionKey)) {
    seenSessionBlocks.add(sessionKey);
    pendingLogs.push({
      channel,
      tag: matchedKey,
      action: 'ban',
      blockedAt: Date.now()
    });
    notifyAutoBlock(
      'ban',
      matchedKey,
      t('toast.autoBanned', {
        channel: channel || 'невідомий канал',
        tag: tagMap[matchedKey]?.label || matchedKey
      })
    );
  }
}

function applyCategoryRuleAction(card, channel, categoryKey) {
  const rule = categoryMap[categoryKey];
  const mode = normalizeMode(rule?.mode);
  card.dataset.tagBlockedKey = categoryKey;
  card.dataset.tagBlockedAction = mode;
  card.dataset.tagBlockedSource = 'category';

  const isCategoryCard =
    card?.classList?.contains('game-card') ||
    Boolean(card?.closest?.('.game-card'));
  if (isCategoryCard) {
    hideCard(card);
    return;
  }

  hideCard(card);

  const displayCategory = rule?.label || categoryKey;
  const cleanChannel = normalizeChannel(channel);
  if (mode === 'ban') {
    if (!cleanChannel) {
      pendingCategoryIncrements[categoryKey] = (pendingCategoryIncrements[categoryKey] || 0) + 1;
      scheduleFlush();
      return;
    }
    const sessionKey = `ban::${cleanChannel}`;
    if (!bannedChannels.has(cleanChannel) && !pendingBans.has(cleanChannel)) {
      pendingBans.add(cleanChannel);
      bannedChannels.add(cleanChannel);
      pendingCategoryIncrements[categoryKey] = (pendingCategoryIncrements[categoryKey] || 0) + 1;
    }
    if (!seenSessionBlocks.has(sessionKey)) {
      seenSessionBlocks.add(sessionKey);
      pendingLogs.push({
        channel,
        tag: categoryKey,
        action: 'ban',
        blockedAt: Date.now(),
        source: 'category'
      });
      notifyAutoBlock(
        'ban',
        categoryKey,
        t('toast.autoBannedCategory', { channel, category: displayCategory }),
        'category'
      );
    }
  } else {
    pendingCategoryIncrements[categoryKey] = (pendingCategoryIncrements[categoryKey] || 0) + 1;
    const isCategoryCard =
      card?.classList?.contains('game-card') ||
      Boolean(card?.closest?.('.game-card'));
    if (!isCategoryCard) {
      pendingLogs.push({
        channel: channel || t('content.unknownChannel'),
        tag: categoryKey,
        action: 'ignore',
        blockedAt: Date.now(),
        source: 'category'
      });
    }
    notifyAutoBlock(
      'ignore',
      categoryKey,
      t('toast.autoIgnoredCategory', {
        channel: channel || t('content.unknownChannel'),
        category: displayCategory
      }),
      'category'
    );
  }
  scheduleFlush();
}

function filterStreams() {
  syncCardMenuButtons();
  syncCategoryNotice();
  syncHiddenWrappers();
  const keys = Object.keys(tagMap);
  const categoryKeys = Object.keys(categoryMap);
  if (keys.length === 0 && categoryKeys.length === 0 && bannedChannels.size === 0) return;

  const cards = findStreamCards();
  let newlyHidden = 0;

  for (const card of cards) {
    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);
    if (isRestoredCard(card, cleanChannel) || card.dataset.tagBlockedKey) continue;
    const matchedCategory = findMatchingCategoryKey(card);

    if (cleanChannel && bannedChannels.has(cleanChannel)) {
      if (matchedCategory && normalizeMode(categoryMap[matchedCategory]?.mode) === 'ban') {
        applyCategoryRuleAction(card, channel, matchedCategory);
        newlyHidden += 1;
        continue;
      }
      card.dataset.tagBlockedKey = '__banned_channel__';
      card.dataset.tagBlockedAction = 'ban';
      hideCard(card);
      newlyHidden += 1;
      const sessionKey = `ban::${cleanChannel}`;
      if (!seenSessionBlocks.has(sessionKey)) {
        seenSessionBlocks.add(sessionKey);
        notifyAutoBlock('bannedChannel', null, t('toast.autoBannedChannel', { channel }));
      }
      continue;
    }

    const matchedKey = findMatchingTagKey(extractTagTexts(card));
    const categoryMode = normalizeMode(categoryMap[matchedCategory]?.mode);
    const tagMode = normalizeMode(tagMap[matchedKey]?.mode);
    if (matchedCategory && categoryMode === 'ban') {
      applyCategoryRuleAction(card, channel, matchedCategory);
      newlyHidden += 1;
      continue;
    }
    if (matchedKey && tagMode === 'ban') {
      applyLocalBanAction(card, channel, matchedKey);
    } else if (matchedCategory) {
      applyCategoryRuleAction(card, channel, matchedCategory);
    } else if (matchedKey) {
      applyIgnoreAction(card, channel, matchedKey);
    } else {
      continue;
    }

    newlyHidden += 1;
    scheduleFlush();
  }

}

