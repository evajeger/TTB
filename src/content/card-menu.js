(function (global) {
  const STYLE_ID = 'ttb-card-menu-styles';
  let activeMenu = null;
  let activeAnchor = null;
  let activeAnchorRect = null;
  let positionCheckTimer = null;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      [data-ttb-card-action]{position:absolute;z-index:2147483000;top:8px;right:8px;width:34px;height:34px;padding:0;border:1px solid rgba(255,255,255,.35);border-radius:8px;background:#9147ff;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.55);cursor:pointer;font:900 11px/34px Inter,Roboto,sans-serif;text-align:center}
      [data-ttb-card-action]:hover,[data-ttb-card-action]:focus-visible{background:#772ce8;outline:2px solid #fff;outline-offset:2px}
      #ttb-card-menu{position:fixed;z-index:2147483647;width:272px;box-sizing:border-box;padding:8px;background:#18181b;color:#efeff1;border:1px solid #53535f;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.6);font:13px/1.35 Inter,Roboto,Helvetica Neue,Arial,sans-serif}
      #ttb-card-menu .ttb-menu-head{position:relative;display:flex;align-items:center;min-height:34px;padding:2px 68px 8px 6px;font-weight:700}
      #ttb-card-menu .ttb-head-controls{position:absolute;top:0;right:0;display:flex;gap:2px}
      #ttb-card-menu .ttb-close,#ttb-card-menu .ttb-back{width:32px;height:32px;padding:0;border:0;border-radius:6px;background:transparent;color:#efeff1;cursor:pointer;font-size:18px;line-height:32px;text-align:center}
      #ttb-card-menu .ttb-close:hover{background:#3a3a3d}
      #ttb-card-menu .ttb-back:hover{background:#3a3a3d}
      #ttb-card-menu button[data-ttb-menu-item]{width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0;padding:9px 10px;border:0;border-radius:7px;background:transparent;color:#efeff1;text-align:left;cursor:pointer}
      #ttb-card-menu button[data-ttb-menu-item]:hover,#ttb-card-menu button[data-ttb-menu-item]:focus-visible{background:#26262c;outline:none}
      #ttb-card-menu .ttb-section{padding:7px 6px 3px;color:#adadb8;font-size:11px;font-weight:800;text-transform:uppercase}
      #ttb-card-menu .ttb-detail{display:grid;gap:8px}
      #ttb-card-menu label{display:grid;gap:5px;padding:4px 6px;color:#d4d4dc;font-size:12px;font-weight:700}
      #ttb-card-menu select{width:100%;box-sizing:border-box;height:34px;padding:0 8px;border:1px solid #53535f;border-radius:6px;background:#26262c;color:#efeff1}
      #ttb-card-menu .ttb-actions{display:flex;justify-content:flex-end;gap:7px;padding:6px}
      #ttb-card-menu .ttb-actions button{height:34px;padding:0 12px;border-radius:6px;cursor:pointer;font-weight:700}
      #ttb-card-menu .ttb-save{border:1px solid #9147ff;background:#9147ff;color:#fff}
      #ttb-card-menu .ttb-cancel{border:1px solid #53535f;background:#26262c;color:#efeff1}
      #ttb-card-menu .ttb-status{min-height:18px;padding:2px 6px;color:#ffb3b3;font-size:12px}
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function close() {
    if (!activeMenu) return;
    document.querySelectorAll('[data-ttb-card-action][aria-expanded="true"]').forEach((button) => {
      button.setAttribute('aria-expanded', 'false');
    });
    activeMenu.remove();
    activeMenu = null;
    activeAnchor = null;
    activeAnchorRect = null;
    if (positionCheckTimer) {
      clearTimeout(positionCheckTimer);
      positionCheckTimer = null;
    }
  }

  function placeMenu(menu, anchor) {
    const rect = anchor.getBoundingClientRect();
    const width = 272;
    const height = menu.offsetHeight || 260;
    let left = rect.right - width;
    let top = rect.bottom + 6;
    if (left < 8) left = 8;
    if (left + width > innerWidth - 8) left = innerWidth - width - 8;
    if (top + height > innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function startPositionTracking(anchor) {
    activeAnchor = anchor;
    activeAnchorRect = anchor.getBoundingClientRect();
    if (positionCheckTimer) clearTimeout(positionCheckTimer);
    positionCheckTimer = setTimeout(() => {
      if (!activeMenu || !activeAnchor?.isConnected) {
        close();
        return;
      }
      const rect = activeAnchor.getBoundingClientRect();
      if (
        Math.abs(rect.left - activeAnchorRect.left) > 50 ||
        Math.abs(rect.top - activeAnchorRect.top) > 50 ||
        Math.abs(rect.width - activeAnchorRect.width) > 50 ||
        Math.abs(rect.height - activeAnchorRect.height) > 50
      ) {
        close();
        return;
      }
      positionCheckTimer = setTimeout(() => {
        if (!activeMenu || !activeAnchor?.isConnected) {
          close();
          return;
        }
        const nextRect = activeAnchor.getBoundingClientRect();
        if (
          Math.abs(nextRect.left - activeAnchorRect.left) > 50 ||
          Math.abs(nextRect.top - activeAnchorRect.top) > 50
        ) close();
        positionCheckTimer = null;
      }, 750);
    }, 250);
  }

  function head(menu, title, backAction) {
    const row = document.createElement('div');
    row.className = 'ttb-menu-head';
    const titleEl = document.createElement('span');
    titleEl.textContent = title;
    const controls = document.createElement('div');
    controls.className = 'ttb-head-controls';
    if (backAction) {
      const backButton = document.createElement('button');
      backButton.type = 'button';
      backButton.className = 'ttb-back';
      backButton.textContent = '‹';
      backButton.setAttribute('aria-label', t('content.cardMenuCancel'));
      backButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        backAction();
      });
      controls.appendChild(backButton);
    }
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'ttb-close';
    closeButton.textContent = '×';
    closeButton.setAttribute('aria-label', t('content.closeNotice'));
    closeButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      close();
    });
    controls.appendChild(closeButton);
    row.append(titleEl, controls);
    menu.appendChild(row);
  }

  function createMenu(anchor) {
    ensureStyles();
    close();
    const menu = document.createElement('div');
    menu.id = 'ttb-card-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', t('content.cardMenuTitle'));
    document.documentElement.appendChild(menu);
    activeMenu = menu;
    anchor.setAttribute?.('aria-expanded', 'true');
    placeMenu(menu, anchor);
    startPositionTracking(anchor);
    return menu;
  }

  function detailView(card, anchor, type, key, label) {
    if (!key) return;
    const menu = createMenu(anchor);
    head(menu, label, () => openMain(card, anchor));

    const body = document.createElement('div');
    body.className = 'ttb-detail';

    const existing = type === 'tag' ? tagMap[key] : categoryMap[key];
    const mode = normalizeMode(existing?.mode);
    const mutedRules = type === 'tag'
      ? notifySettings.mutedTags
      : notifySettings.mutedCategories;
    const partialSet = type === 'tag' ? partialTagSet : partialCategorySet;

    const actionLabel = document.createElement('label');
    actionLabel.textContent = t('content.cardMenuAction');
    const modeSelect = document.createElement('select');
    const ignoreOption = new Option(t('content.cardMenuModeIgnore'), 'ignore');
    const banOption = new Option(t('content.cardMenuModeBan'), 'ban');
    modeSelect.append(ignoreOption, banOption);
    modeSelect.value = mode;
    actionLabel.appendChild(modeSelect);

    const notifyLabel = document.createElement('label');
    notifyLabel.textContent = t('content.cardMenuNotifications');
    const notifySelect = document.createElement('select');
    notifySelect.append(
      new Option(t('content.cardMenuNotificationsOn'), 'on'),
      new Option(t('content.cardMenuNotificationsOff'), 'off')
    );
    notifySelect.value = mutedRules.includes(key) ? 'off' : 'on';
    notifyLabel.appendChild(notifySelect);

    const matchLabel = document.createElement('label');
    matchLabel.textContent = t('content.cardMenuMatch');
    const matchSelect = document.createElement('select');
    matchSelect.append(
      new Option(t('content.cardMenuMatchExact'), 'exact'),
      new Option(t('content.cardMenuMatchPartial'), 'partial')
    );
    matchSelect.value = partialSet.has(key) ? 'partial' : 'exact';
    matchLabel.appendChild(matchSelect);

    const status = document.createElement('div');
    status.className = 'ttb-status';
    const actions = document.createElement('div');
    actions.className = 'ttb-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'ttb-cancel';
    cancel.textContent = t('content.cardMenuCancel');
    cancel.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMain(card, anchor);
    });
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'ttb-save';
    save.textContent = t('content.cardMenuSave');
    save.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      card.dataset.ttbManualAction = '1';
      save.disabled = true;
      const res = await txCall('setRulePreferences', {
        type,
        key,
        label,
        mode: modeSelect.value,
        notify: notifySelect.value === 'on',
        partial: matchSelect.value === 'partial'
      });
      if (!res.ok) {
        delete card.dataset.ttbManualAction;
        status.textContent = t('content.cardMenuSaveFailed');
        save.disabled = false;
        return;
      }
      if (res.result?.reason === 'conflict') {
        delete card.dataset.ttbManualAction;
        status.textContent = t('content.cardMenuConflict');
        save.disabled = false;
        return;
      }
      status.textContent = t('content.cardMenuSaved');
      setTimeout(close, 180);
    });
    actions.append(cancel, save);
    body.append(actionLabel, notifyLabel, matchLabel, status, actions);
    menu.appendChild(body);
    placeMenu(menu, anchor);
  }

  function openMain(card, anchor) {
    const menu = createMenu(anchor);
    head(menu, t('content.cardMenuTitle'));

    const channel = extractChannelName(card);
    const isCategoryCard = Boolean(card.classList?.contains('game-card')) ||
      Boolean(card.matches?.('[data-a-target^="card-"]')) ||
      Boolean(card.dataset?.ttbCategoryPage === '1');
    const cleanChannel = normalizeChannel(channel);
    if (cleanChannel && bannedChannels.has(cleanChannel)) {
      const unblockChannel = document.createElement('button');
      unblockChannel.type = 'button';
      unblockChannel.dataset.ttbMenuItem = '1';
      unblockChannel.textContent = t('content.cardMenuUnblockChannel');
      unblockChannel.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const res = await txCall('unbanChannel', { channel });
        if (res.ok) {
          showToast(t('toast.channelUnbanned', { channel }));
          filterStreams();
          close();
        }
      });
      menu.appendChild(unblockChannel);
    }
    if (channel && !isCategoryCard && !bannedChannels.has(cleanChannel)) {
      const ban = document.createElement('button');
      ban.type = 'button';
      ban.dataset.ttbMenuItem = '1';
      ban.textContent = t('content.cardMenuBanChannel');
      ban.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        card.dataset.ttbManualAction = '1';
        const saved = await applyChannelBanFromContext(channel);
        if (!saved) delete card.dataset.ttbManualAction;
        close();
      });
      menu.appendChild(ban);
    }

    const tags = extractTagTexts(card);
    if (tags.length) {
      const section = document.createElement('div');
      section.className = 'ttb-section';
      section.textContent = t('content.cardMenuTags');
      menu.appendChild(section);
      for (const key of tags) {
        if (tagMap[key]) {
          const unblockTag = document.createElement('button');
          unblockTag.type = 'button';
          unblockTag.dataset.ttbMenuItem = '1';
          unblockTag.textContent = t('content.cardMenuUnblockTag', {
            tag: tagMap[key]?.label || key
          });
          unblockTag.addEventListener('click', async (event) => {
            event.preventDefault();
            event.stopPropagation();
            const res = await txCall('removeTag', { key });
            if (res.ok) {
              showToast(t('toast.ruleUnblocked', { rule: tagMap[key]?.label || key }));
              filterStreams();
              close();
            }
          });
          menu.appendChild(unblockTag);
        }
        const item = document.createElement('button');
        item.type = 'button';
        item.dataset.ttbMenuItem = '1';
        item.textContent = tagMap[key]?.label || key;
        item.appendChild(Object.assign(document.createElement('span'), {
          textContent: '›'
        }));
        item.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          detailView(card, anchor, 'tag', key, tagMap[key]?.label || key);
        });
        menu.appendChild(item);
      }
    }

    const categories = extractCategoryTexts(card);
    if (categories.length) {
      const section = document.createElement('div');
      section.className = 'ttb-section';
      section.textContent = t('content.cardMenuCategory');
      menu.appendChild(section);
      for (const key of categories) {
        if (categoryMap[key]) {
          const unblockCategory = document.createElement('button');
          unblockCategory.type = 'button';
          unblockCategory.dataset.ttbMenuItem = '1';
          unblockCategory.textContent = t('content.cardMenuUnblockCategory', {
            category: categoryMap[key]?.label || key
          });
          unblockCategory.addEventListener('click', async (event) => {
            event.preventDefault();
            event.stopPropagation();
            const res = await txCall('removeCategoryRule', { key });
            if (res.ok) {
              showToast(t('toast.ruleUnblocked', { rule: categoryMap[key]?.label || key }));
              filterStreams();
              close();
            }
          });
          menu.appendChild(unblockCategory);
        }
        const item = document.createElement('button');
        item.type = 'button';
        item.dataset.ttbMenuItem = '1';
        item.textContent = categoryMap[key]?.label || key;
        item.appendChild(Object.assign(document.createElement('span'), {
          textContent: '›'
        }));
        item.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          detailView(card, anchor, 'category', key, categoryMap[key]?.label || key);
        });
        menu.appendChild(item);
      }
    }
    placeMenu(menu, anchor);
  }

  function attach(card, options = {}) {
    ensureStyles();
    let button = card.querySelector(':scope > [data-ttb-card-action]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.ttbCardAction = '1';
      button.textContent = 'TTB';
      button.setAttribute('aria-label', t('content.cardMenuTitle'));
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      if (options.inline) {
        button.style.position = 'static';
        button.style.width = '46px';
        button.style.height = '34px';
        button.style.margin = '0';
        button.style.border = '0';
        button.style.boxShadow = 'none';
        button.style.outline = 'none';
        button.style.borderRadius = '10px';
        button.style.overflow = 'hidden';
        button.style.isolation = 'isolate';
        button.style.flex = '0 0 auto';
        button.style.boxSizing = 'border-box';
        button.style.zIndex = '1';
      }
      const position = getComputedStyle(card).position;
      if (!options.inline && position === 'static') card.style.position = 'relative';
      if (options.inline) {
        let wrapper = card.querySelector(':scope > [data-ttb-inline-wrapper]');
        if (!wrapper) {
          wrapper = document.createElement('span');
          wrapper.dataset.ttbInlineWrapper = '1';
          Object.assign(wrapper.style, {
            display: 'inline-flex',
            width: '42px',
            height: '34px',
            marginLeft: '12px',
            flex: '0 0 auto',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '17px',
            overflow: 'hidden',
            zIndex: '1'
          });
          card.appendChild(wrapper);
        }
        wrapper.appendChild(button);
      } else {
        card.appendChild(button);
      }
    }
    button.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (activeMenu) close();
      else openMain(card, button);
    };
  }

  document.addEventListener('click', (event) => {
    if (activeMenu && !activeMenu.contains(event.target) && !event.target.closest('[data-ttb-card-action]')) {
      close();
    }
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  window.addEventListener('scroll', () => close(), true);
  window.addEventListener('wheel', () => close(), { passive: true });
  window.addEventListener('touchmove', () => close(), { passive: true });
  window.addEventListener('resize', () => close(), { passive: true });

  global.TTB_CARD_MENU = { attach, close, isOpen: () => activeMenu !== null };
})(globalThis);
