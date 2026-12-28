function isCategoryCard(card) {
  return Boolean(card?.classList?.contains('game-card')) ||
    Boolean(card?.closest?.('.game-card'));
}

function hideCard(card) {
  if (isCategoryCard(card)) {
    card.style.visibility = '';
    card.style.pointerEvents = '';
    card.dataset.ttbCategoryHidden = '1';
    if (!card._ttbNotice) createHiddenNotice(card, card);
    updateHiddenCard(card, card);
    return;
  }
  const gridItem = getCardContainer(card);
  if (gridItem && gridItem.dataset.ttbHidden !== '1') {
    // Не прибираємо елемент з верстки (display: none), інакше решта карток
    // розтягується на звільнене місце. Ховаємо visibility на місці: висота карток не змінюється.
    gridItem.dataset.ttbHidden = '1';
    // Запам'ятовуємо, що саме приховано: Twitch може перевикористати цей вузол для іншого стріму.
    gridItem._ttbCard = card;
    gridItem._ttbChannel = normalizeChannel(extractChannelName(card));
    gridItem.style.visibility = 'hidden';
    gridItem.style.pointerEvents = 'none';
    queueNotInterested(card);
  }
  updateHiddenCard(gridItem, card);
}

function showCard(card) {
  if (isCategoryCard(card)) {
    removeHiddenNotice(card);
    restoredCards.delete(card);
    delete card.dataset.ttbCategoryHidden;
    delete card.dataset.tagBlockedKey;
    delete card.dataset.tagBlockedAction;
    delete card.dataset.tagBlockedSource;
    delete card.dataset.ttbCategoryHidden;
    delete card.dataset.ttbManualAction;
    delete card.dataset.ttbNotInterested;
    return;
  }
  const gridItem = getCardContainer(card);
  if (gridItem && gridItem.dataset.ttbHidden === '1') {
    removeHiddenNotice(gridItem);
    delete gridItem.dataset.ttbHidden;
    gridItem.style.order = '';
    gridItem.style.visibility = '';
    gridItem.style.pointerEvents = '';
    gridItem._ttbCard = null;
    gridItem._ttbChannel = null;
  }
  restoredCards.delete(card);
  delete card.dataset.tagBlockedKey;
  delete card.dataset.tagBlockedAction;
  delete card.dataset.tagBlockedSource;
  delete card.dataset.ttbManualAction;
}

function isRestoredCard(card, channel = normalizeChannel(extractChannelName(card))) {
  if (!restoredCards.has(card)) return false;
  const restoredValue = restoredCards.get(card);
  if (
    String(restoredValue || '').startsWith('__category__::') &&
    (card.classList?.contains('game-card') || Boolean(card.closest?.('.game-card')))
  ) {
    const restoredCategory = String(restoredValue).slice('__category__::'.length);
    const currentCategory = findMatchingCategoryKey(card);
    if (currentCategory === restoredCategory) return true;
    restoredCards.delete(card);
    delete card.dataset.ttbCategoryHidden;
    delete card.dataset.tagBlockedKey;
    delete card.dataset.tagBlockedAction;
    delete card.dataset.tagBlockedSource;
    delete card.dataset.ttbManualAction;
    delete card.dataset.ttbNotInterested;
    return false;
  }
  if (restoredValue === channel) return true;
  restoredCards.delete(card);
  delete card.dataset.ttbCategoryHidden;
  delete card.dataset.tagBlockedKey;
  delete card.dataset.tagBlockedAction;
  delete card.dataset.tagBlockedSource;
  delete card.dataset.ttbManualAction;
  delete card.dataset.ttbNotInterested;
  return false;
}

function shouldShowHiddenNotice(card) {
  const isCategoryCard =
    card.classList?.contains('game-card') ||
    Boolean(card.closest?.('.game-card'));
  return (
    isRecommendationPage() ||
    isCategoryPage() ||
    isCategoryCard
  ) && Boolean(card.dataset.tagBlockedKey);
}

function removeHiddenNotice(wrapper) {
  if (!wrapper) return;
  wrapper._ttbNotice?.remove();
  wrapper._ttbNotice = null;
  if (wrapper._ttbCategoryChildren) {
    for (const childState of wrapper._ttbCategoryChildren) {
      childState.child.style.visibility = childState.visibility;
      childState.child.style.pointerEvents = childState.pointerEvents;
    }
    wrapper._ttbCategoryChildren = null;
  }
  if (wrapper._ttbOriginalPosition !== undefined) {
    wrapper.style.position = wrapper._ttbOriginalPosition;
    wrapper._ttbOriginalPosition = undefined;
  }
  const card = wrapper._ttbCard;
  if (card) {
    if (wrapper._ttbOriginalCardVisibility !== undefined) {
      card.style.visibility = wrapper._ttbOriginalCardVisibility;
      wrapper._ttbOriginalCardVisibility = undefined;
    }
    if (wrapper._ttbOriginalCardPointerEvents !== undefined) {
      card.style.pointerEvents = wrapper._ttbOriginalCardPointerEvents;
      wrapper._ttbOriginalCardPointerEvents = undefined;
    }
  }
}

function createHiddenNotice(wrapper, card) {
  const notice = document.createElement('div');
  notice.dataset.ttbNotice = '1';
  Object.assign(notice.style, {
    position: 'absolute',
    inset: '0',
    zIndex: '1',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    padding: '16px',
    overflow: 'auto',
    color: '#efeff1',
    background: '#18181b',
    border: '1px solid #53535f',
    borderRadius: '4px',
    textAlign: 'center',
    font: '14px/1.4 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif',
    visibility: 'visible',
    pointerEvents: 'auto'
  });

  const message = document.createElement('div');
  message.dataset.ttbNoticeMessage = '1';
  notice.appendChild(message);

  const help = document.createElement('button');
  help.type = 'button';
  help.textContent = '?';
  help.setAttribute('aria-label', t('content.hiddenNoticeHelp'));
  help.title = t('content.hiddenNoticeHelp');
  Object.assign(help.style, {
    position: 'absolute',
    top: '8px',
    right: '8px',
    width: '24px',
    height: '24px',
    padding: '0',
    border: '1px solid #adadb8',
    borderRadius: '50%',
    color: '#efeff1',
    background: '#26262c',
    cursor: 'help',
    font: 'bold 14px/1 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
  });
  help.addEventListener('click', (event) => event.stopPropagation());
  notice.appendChild(help);

  const restore = document.createElement('button');
  restore.type = 'button';
  restore.dataset.ttbRestore = '1';
  Object.assign(restore.style, {
    minWidth: 'max-content',
    maxWidth: 'calc(100% - 32px)',
    padding: '7px 12px',
    border: '1px solid #9147ff',
    borderRadius: '4px',
    color: '#fff',
    background: '#772ce8',
    cursor: 'pointer',
    font: '600 13px Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
  });
  restore.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const isCategoryCard =
      card.classList?.contains('game-card') ||
      Boolean(card.closest?.('.game-card'));
    restoredCards.set(
      card,
      isCategoryCard
        ? `__category__::${normalizeTagKey(card.dataset.tagBlockedKey || extractCategoryTexts(card)[0])}`
        : normalizeChannel(extractChannelName(card))
    );
    removeHiddenNotice(wrapper);
    delete wrapper.dataset.ttbHidden;
    delete card.dataset.ttbCategoryHidden;
    wrapper.style.order = '';
    wrapper.style.visibility = '';
    wrapper.style.pointerEvents = '';
    if (!isCategoryCard) {
      wrapper._ttbCard = null;
      wrapper._ttbChannel = null;
    }
  });
  notice.appendChild(restore);

  if (isCategoryCard(wrapper)) {
    const categoryKey = card.dataset.tagBlockedKey || '';
    const categoryLabel = categoryMap[categoryKey]?.label || categoryKey;
    message.textContent = categoryLabel
      ? t('content.hiddenCategoryPreferenceMessage', { category: categoryLabel })
      : t('content.hiddenCategoryPreferenceMessage', { category: t('content.unknownChannel') });
    restore.textContent = t('content.restoreCategory');
    const pageHelp = t('content.categoryPageNotice');
    help.setAttribute('aria-label', pageHelp);
    help.title = pageHelp;
  }

  wrapper._ttbOriginalPosition = wrapper.style.position;
  if (getComputedStyle(wrapper).position === 'static') wrapper.style.position = 'relative';
  if (wrapper !== card) {
    wrapper._ttbOriginalCardVisibility = card.style.visibility;
    wrapper._ttbOriginalCardPointerEvents = card.style.pointerEvents;
    card.style.visibility = 'hidden';
    card.style.pointerEvents = 'none';
  }
  if (isCategoryCard(wrapper)) {
    wrapper._ttbCategoryChildren = [];
    for (const child of [...wrapper.children]) {
      if (child === notice || child.dataset?.ttbCardAction === '1') continue;
      wrapper._ttbCategoryChildren.push({
        child,
        visibility: child.style.visibility,
        pointerEvents: child.style.pointerEvents
      });
      child.style.visibility = 'hidden';
      child.style.pointerEvents = 'none';
    }
  }
  wrapper.style.visibility = '';
  wrapper.style.pointerEvents = '';
  wrapper.appendChild(notice);
  wrapper._ttbNotice = notice;
}

function updateHiddenCard(wrapper, card) {
  if (!wrapper) return;
  if (
    wrapper.dataset.ttbHidden !== '1' &&
    !isCategoryCard(wrapper)
  ) return;
  if (!shouldShowHiddenNotice(card)) {
    removeHiddenNotice(wrapper);
    wrapper.style.visibility = 'hidden';
    wrapper.style.pointerEvents = 'none';
    return;
  }

  if (!wrapper._ttbNotice) createHiddenNotice(wrapper, card);
  const channel = extractChannelName(card) || t('content.unknownChannel');
  const isChannelBan = card.dataset.tagBlockedKey === '__banned_channel__';
  const message = isChannelBan
    ? t('content.hiddenChannelBanMessage', { channel })
    : card.dataset.tagBlockedSource === 'category'
      ? t('content.hiddenCategoryPreferenceMessage', {
          category: categoryMap[card.dataset.tagBlockedKey]?.label || card.dataset.tagBlockedKey
        })
    : t('content.hiddenNoticeMessage', {
        channel,
        tag: tagMap[card.dataset.tagBlockedKey]?.label || card.dataset.tagBlockedKey
      });
  wrapper._ttbNotice.querySelector('[data-ttb-notice-message]').textContent = message;
  const restore = wrapper._ttbNotice.querySelector('[data-ttb-restore]');
  const isCategoryCard =
    card.classList?.contains('game-card') ||
    Boolean(card.closest?.('.game-card'));
  restore.textContent = t(isCategoryCard ? 'content.restoreCategory' : 'content.restoreStream');
  const action = card.dataset.tagBlockedAction;
  const isAutoClickEnabled =
    isRecommendationPage() && autoNotInterestedEnabled && autoNotInterestedFor[action];
  const help = wrapper._ttbNotice.querySelector('button[aria-label]');
  const helpText = isCategoryPage() || isDirectoryPage()
    ? t('content.categoryPageNotice')
    : t(isAutoClickEnabled ? 'content.hiddenNoticeHelpActive' : 'content.hiddenNoticeHelp');
  help.setAttribute('aria-label', helpText);
  help.title = helpText;
}

function refreshHiddenNotices() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    if (!card?.isConnected || !card.dataset.tagBlockedKey) return;
    updateHiddenCard(wrapper, card);
  });
}

function unhideWrapper(wrapper) {
  removeHiddenNotice(wrapper);
  delete wrapper.dataset.ttbHidden;
  wrapper.style.order = '';
  wrapper.style.visibility = '';
  wrapper.style.pointerEvents = '';
  if (wrapper._ttbCard) {
    delete wrapper._ttbCard.dataset.tagBlockedKey;
    delete wrapper._ttbCard.dataset.tagBlockedAction;
    delete wrapper._ttbCard.dataset.tagBlockedSource;
    delete wrapper._ttbCard.dataset.ttbManualAction;
    delete wrapper._ttbCard.dataset.ttbNotInterested;
  }
  wrapper._ttbCard = null;
  wrapper._ttbChannel = null;
}

// Звіряє приховані контейнери з тим, що зараз у DOM. Якщо картка замінена або канал змінився,
// контейнер показується, а старі мітки знімаються. Фільтр далі перевіряє нову картку заново.
function syncHiddenWrappers() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    const stillSameCard = card && card.isConnected && wrapper.contains(card);
    const currentChannel = stillSameCard ? normalizeChannel(extractChannelName(card)) : '';
    const channelChanged = currentChannel && currentChannel !== wrapper._ttbChannel;

    if (stillSameCard && !channelChanged) return;

    if (card) {
      delete card.dataset.tagBlockedKey;
      delete card.dataset.tagBlockedAction;
      delete card.dataset.tagBlockedSource;
      delete card.dataset.ttbNotInterested;
    }
    unhideWrapper(wrapper);
  });
}

function reconcileHiddenCards() {
  document.querySelectorAll('[data-tag-blocked-key]').forEach((card) => {
    if (isRestoredCard(card)) return;
    const blockedKey = card.dataset.tagBlockedKey;
    const blockedSource = card.dataset.tagBlockedSource;
    const channel = extractChannelName(card);
    const cleanChannel = normalizeChannel(channel);

    if (blockedSource === 'category') {
      const matchingCategory = findMatchingCategoryKey(card);
      if (
        matchingCategory &&
        matchingCategory === blockedKey &&
        normalizeMode(categoryMap[matchingCategory]?.mode) === normalizeMode(card.dataset.tagBlockedAction)
      ) {
        return;
      }
      showCard(card);
      return;
    }

    if (cleanChannel && bannedChannels.has(cleanChannel)) return;

    if (blockedKey === '__banned_channel__') {
      showCard(card);
      return;
    }

    if (blockedKey && blockedKey !== '__banned_channel__' && tagMap[blockedKey]) {
      return;
    }

    const cardTags = extractTagTexts(card);
    if (findMatchingTagKey(cardTags)) return;

    showCard(card);
  });
}

// Черга автоматичних сповіщень: показуємо по одному з паузою, щоб не засмічувати екран.
