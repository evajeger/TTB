(function (global) {
  const extApi = global.browser ?? global.chrome;
  const storageArea = extApi?.storage?.local;
  const i18n = global.TTB_I18N;

  const MENU_IGNORE_ID = 'ttb-ignore-tag';
  const MENU_BAN_ID = 'ttb-ban-tag';
  const MENU_BAN_CHANNEL_ID = 'ttb-ban-channel';
  const TWITCH_PATTERNS = ['*://*.twitch.tv/*'];

  async function setup() {
    if (!extApi?.contextMenus) return;
    const lang = await i18n.loadLang(storageArea);
    extApi.contextMenus.removeAll(() => {
      extApi.contextMenus.create({
        id: MENU_IGNORE_ID,
        title: i18n.t(lang, 'contextMenu.ignoreTag'),
        contexts: ['selection', 'link', 'page'],
        documentUrlPatterns: TWITCH_PATTERNS
      });
      extApi.contextMenus.create({
        id: MENU_BAN_ID,
        title: i18n.t(lang, 'contextMenu.banTag'),
        contexts: ['selection', 'link', 'page'],
        documentUrlPatterns: TWITCH_PATTERNS
      });
      extApi.contextMenus.create({
        id: MENU_BAN_CHANNEL_ID,
        title: i18n.t(lang, 'contextMenu.banChannel'),
        contexts: ['selection', 'link', 'page'],
        documentUrlPatterns: TWITCH_PATTERNS
      });
    });
  }

  async function handleClick(info, tab) {
    if (!tab?.id) return;

    if (info.menuItemId === MENU_IGNORE_ID || info.menuItemId === MENU_BAN_ID) {
      const action = info.menuItemId === MENU_BAN_ID ? 'ban' : 'ignore';
      try {
        await extApi.tabs.sendMessage(tab.id, {
          type: 'TTB_CONTEXT_TAG_ACTION',
          action,
          selectionText: info.selectionText || ''
        });
      } catch {
        // The tab may have been open before the extension was reloaded.
      }
      return;
    }

    if (info.menuItemId === MENU_BAN_CHANNEL_ID) {
      try {
        await extApi.tabs.sendMessage(tab.id, {
          type: 'TTB_CONTEXT_BAN_CHANNEL',
          linkUrl: info.linkUrl || '',
          selectionText: info.selectionText || ''
        });
      } catch {
        // The tab may have been open before the extension was reloaded.
      }
    }
  }

  function registerListeners() {
    extApi?.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName && areaName !== 'local') return;
      if (changes[i18n.STORAGE_KEY]) setup();
    });
    extApi.runtime.onInstalled?.addListener(setup);
    extApi.contextMenus?.onClicked?.addListener(handleClick);
  }

  global.TTB_CONTEXT_MENUS = { setup, registerListeners };
})(globalThis);
