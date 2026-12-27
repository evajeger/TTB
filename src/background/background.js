if (typeof globalThis.TTB_I18N === 'undefined' && typeof importScripts === 'function') {
  importScripts(
    '../shared/locales/uk.js',
    '../shared/locales/en.js',
    '../shared/locales/de.js',
    '../shared/locales/pl.js',
    '../shared/locales/lt.js',
    '../shared/locales/lv.js',
    '../shared/locales/et.js',
    '../shared/locales/nb.js',
    '../shared/locales/sv.js',
    '../shared/locales/fi.js',
    '../shared/locales/nl.js',
    '../shared/locales/fr.js',
    '../shared/locales/sk.js',
    '../shared/locales/cs.js',
    '../shared/locales/hu.js',
    '../shared/locales/ro.js',
    '../shared/locales/bg.js',
    '../shared/locales/sr.js',
    '../shared/locales/es.js',
    '../shared/i18n.js'
  );
}
if (typeof globalThis.TTB_CONTEXT_MENUS === 'undefined' && typeof importScripts === 'function') {
  importScripts('context-menus.js');
}
if (typeof globalThis.TTB_BACKGROUND_TRANSACTIONS === 'undefined' && typeof importScripts === 'function') {
  importScripts('transactions.js');
}

const extApi = globalThis.browser ?? globalThis.chrome;

globalThis.TTB_CONTEXT_MENUS.registerListeners();

extApi.action.onClicked.addListener(() => {
  extApi.tabs.create({
    url: extApi.runtime.getURL('src/pages/options/options.html')
  });
});
