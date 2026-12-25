const extApi = globalThis.browser ?? globalThis.chrome;
const storageArea = extApi?.storage?.local;

const MENU_IGNORE_ID = 'ttb-ignore-tag';
const MENU_BAN_ID = 'ttb-ban-tag';
const MENU_BAN_CHANNEL_ID = 'ttb-ban-channel';
const TWITCH_PATTERNS = ['*://*.twitch.tv/*'];

function setupContextMenus() {
  if (!extApi?.contextMenus) return;
  extApi.contextMenus.removeAll(() => {
    extApi.contextMenus.create({
      id: MENU_IGNORE_ID,
      title: 'Ігнорувати тег',
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
    extApi.contextMenus.create({
      id: MENU_BAN_ID,
      title: 'Заблокувати тег',
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
    extApi.contextMenus.create({
      id: MENU_BAN_CHANNEL_ID,
      title: 'Забанити канал',
      contexts: ['selection', 'link', 'page'],
      documentUrlPatterns: TWITCH_PATTERNS
    });
  });
}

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
    url: extApi.runtime.getURL('options.html')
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
