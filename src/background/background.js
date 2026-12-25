if (typeof globalThis.TTB_I18N === 'undefined' && typeof importScripts === 'function') {
  importScripts('../shared/i18n.js');
}

const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;
const i18n = globalThis.TTB_I18N;

const MENU_IGNORE_ID = 'ttb-ignore-tag';
const MENU_BAN_ID = 'ttb-ban-tag';
const MENU_BAN_CHANNEL_ID = 'ttb-ban-channel';
const TWITCH_PATTERNS = ['*://*.twitch.tv/*'];

async function setupContextMenus() {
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

extApi?.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName && areaName !== 'local') return;
  if (changes[i18n.STORAGE_KEY]) {
    setupContextMenus();
  }
});

extApi.runtime.onInstalled?.addListener(() => {
  setupContextMenus();
});

extApi.contextMenus?.onClicked?.addListener(async (info, tab) => {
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
      // вкладка могла бути відкрита до перезавантаження розширення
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
      // вкладка могла бути відкрита до перезавантаження розширення
    }
  }
});

extApi.action.onClicked.addListener(() => {
  extApi.tabs.create({
    url: extApi.runtime.getURL('src/pages/options/options.html')
  });
});

extApi.runtime.onStartup?.addListener(async () => {
  setupContextMenus();
  if (!storageArea) return;
  try {
    const res = await storageArea.get(['blockedLogs']);
    const logs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
    const bansOnly = logs.filter((entry) => entry?.action === 'ban');
    await storageArea.set({ blockedLogs: bansOnly });
  } catch {
    // ігноруємо помилки при старті
  }
});
