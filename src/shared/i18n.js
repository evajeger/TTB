(function (global) {
  'use strict';

  const STORAGE_KEY = 'ttbLanguage';
  const MANUAL_REASON_LEGACY = 'особисте рішення';

  // Legacy / alias browser locale codes
  const LANG_ALIASES = {
    no: 'nb',
    nn: 'nb',
    mo: 'ro'
  };

  // Locale dictionaries are loaded before this runtime by the manifests and pages.
  const MESSAGES = global.TTB_I18N_MESSAGES || {};

  const DEFAULT_FALLBACK = 'en';

  function getAvailableLanguages() {
    return Object.keys(MESSAGES).map((code) => ({
      code,
      name: MESSAGES[code]?.meta?.name || code
    }));
  }

  function normalizeLang(code) {
    const clean = String(code || '').trim().toLowerCase();
    if (MESSAGES[clean]) return clean;
    if (LANG_ALIASES[clean]) return LANG_ALIASES[clean];
    const base = clean.split(/[-_]/)[0];
    if (MESSAGES[base]) return base;
    if (LANG_ALIASES[base]) return LANG_ALIASES[base];
    return null;
  }

  function getDateLocale(lang) {
    const active = normalizeLang(lang) || DEFAULT_FALLBACK;
    return MESSAGES[active]?.meta?.dateLocale || 'en-US';
  }

  function detectDefaultLang() {
    const browserLang =
      global.navigator?.language ||
      (Array.isArray(global.navigator?.languages) ? global.navigator.languages[0] : '') ||
      '';
    return normalizeLang(browserLang) || DEFAULT_FALLBACK;
  }

  function getNested(obj, path) {
    return String(path || '')
      .split('.')
      .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function translate(lang, key, vars) {
    const active = normalizeLang(lang) || DEFAULT_FALLBACK;
    let template = getNested(MESSAGES[active], key);
    if (template === undefined) {
      template = getNested(MESSAGES[DEFAULT_FALLBACK], key);
    }
    if (template === undefined) return key;

    if (!vars || typeof vars !== 'object') return String(template);
    return String(template).replace(/\{(\w+)\}/g, (_, name) =>
      vars[name] !== undefined ? String(vars[name]) : `{${name}}`
    );
  }

  function isManualReason(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return false;
    if (clean === MANUAL_REASON_LEGACY || clean === '__manual__') return true;
    return Object.values(MESSAGES).some(
      (dict) => String(dict?.tag?.manualReason || '').trim().toLowerCase() === clean
    );
  }

  async function loadLang(storageArea) {
    if (!storageArea) return detectDefaultLang();
    try {
      const res = await new Promise((resolve) => {
        try {
          const maybePromise = storageArea.get([STORAGE_KEY], (items) => {
            if (global.browser?.runtime?.lastError || global.chrome?.runtime?.lastError) {
              return resolve({});
            }
            resolve(items || {});
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then((items) => resolve(items || {}), () => resolve({}));
          }
        } catch {
          resolve({});
        }
      });
      return normalizeLang(res?.[STORAGE_KEY]) || detectDefaultLang();
    } catch {
      return detectDefaultLang();
    }
  }

  async function saveLang(storageArea, lang) {
    const clean = normalizeLang(lang) || DEFAULT_FALLBACK;
    if (!storageArea) return clean;
    await storageArea.set({ [STORAGE_KEY]: clean });
    return clean;
  }

  function applyDom(lang, root) {
    const scope = root || global.document;
    if (!scope) return;

    if (scope === global.document && global.document.documentElement) {
      global.document.documentElement.lang = normalizeLang(lang) || DEFAULT_FALLBACK;
    }

    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = translate(lang, key);
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', translate(lang, key));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', translate(lang, key));
    });
  }

  global.TTB_I18N = {
    STORAGE_KEY,
    MANUAL_REASON_LEGACY,
    MESSAGES,
    getAvailableLanguages,
    normalizeLang,
    getDateLocale,
    detectDefaultLang,
    t: translate,
    isManualReason,
    loadLang,
    saveLang,
    applyDom
  };
})(globalThis);
