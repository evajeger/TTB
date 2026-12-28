function findMoreButton(card) {
  return (
    card.querySelector('.feedback-card button[aria-expanded]') ||
    card.querySelector('.feedback-card button') ||
    null
  );
}
let notInterestedQueue = Promise.resolve();
// Скільки карток уже чекають у черзі. Понад ліміт не ставимо: інакше після «увімкнення» відкриються сотні меню.
let notInterestedPending = 0;
const NOT_INTERESTED_MAX_PENDING = 40;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isRecommendationPage() {
  return !isCategoryPage() &&
    !isDirectoryPage() &&
    location.pathname === '/';
}

function isCategoryPage() {
  return location.pathname.startsWith('/directory/category/');
}

function isDirectoryPage() {
  return location.pathname === '/directory' ||
    location.pathname.startsWith('/directory/');
}

let categoryNoticePath = location.pathname;
const CATEGORY_NOTICE_DISMISSED_KEY = 'ttb_directory_notice_dismissed_paths';
let categoryNoticeDismissedPaths = new Set();
try {
  const saved = JSON.parse(sessionStorage.getItem(CATEGORY_NOTICE_DISMISSED_KEY) || '[]');
  if (Array.isArray(saved)) {
    categoryNoticeDismissedPaths = new Set(
      saved.filter((path) => typeof path === 'string')
    );
  }
} catch {
  categoryNoticeDismissedPaths = new Set();
}

function saveDismissedCategoryNoticePaths() {
  try {
    sessionStorage.setItem(
      CATEGORY_NOTICE_DISMISSED_KEY,
      JSON.stringify([...categoryNoticeDismissedPaths])
    );
  } catch {
    // SessionStorage may be unavailable in restricted browsing contexts.
  }
}
let categoryNoticeElement = null;

function syncCategoryNotice() {
  const path = location.pathname;
  if (path !== categoryNoticePath) {
    const wasCategoryPage = categoryNoticePath.startsWith('/directory/category/');
    categoryNoticePath = path;
    categoryNoticeElement?.remove();
    categoryNoticeElement = null;
    if (wasCategoryPage && !isCategoryPage() && isRecommendationPage() && autoNotInterestedEnabled) {
      catchUpNotInterested();
    }
  }

  if (!isCategoryPage() && !isDirectoryPage()) {
    categoryNoticeElement?.remove();
    categoryNoticeElement = null;
    return;
  }
  if (categoryNoticeDismissedPaths.has(path)) return;

  const host = document.body || document.documentElement;
  if (!host) return;
  if (!categoryNoticeElement?.isConnected) {
    const notice = document.createElement('div');
    notice.dataset.ttbCategoryNotice = '1';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    Object.assign(notice.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: '2147483647',
      boxSizing: 'border-box',
      width: 'min(420px, calc(100vw - 32px))',
      padding: '16px 46px 16px 16px',
      border: '1px solid #9147ff',
      borderRadius: '10px',
      color: '#efeff1',
      background: '#1f1f23',
      boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
      font: '14px/1.5 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
    });

    const message = document.createElement('div');
    message.dataset.ttbCategoryNoticeMessage = '1';
    notice.appendChild(message);
    notice.addEventListener('click', (event) => event.stopPropagation());

    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    Object.assign(close.style, {
      position: 'absolute',
      top: '8px',
      right: '8px',
      width: '30px',
      height: '30px',
      padding: '0',
      border: '0',
      borderRadius: '4px',
      color: '#efeff1',
      background: 'transparent',
      cursor: 'pointer',
      font: '24px/1 Inter, Roobert, Helvetica Neue, Helvetica, Arial, sans-serif'
    });
    close.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      categoryNoticeDismissedPaths.add(location.pathname);
      saveDismissedCategoryNoticePaths();
      notice.remove();
      categoryNoticeElement = null;
    });
    notice.appendChild(close);
    host.appendChild(notice);
    categoryNoticeElement = notice;
  }

  const message = categoryNoticeElement.querySelector('[data-ttb-category-notice-message]');
  const messageText = t('content.categoryPageNotice');
  if (message.textContent !== messageText) message.textContent = messageText;
  const close = categoryNoticeElement.querySelector('button');
  const closeText = t('content.closeNotice');
  close.setAttribute('aria-label', closeText);
  close.title = closeText;
}

// Пункт меню «Поскаржитись» має стабільний data-a-target, незалежно від мови.
function findReportButtons() {
  return [...document.querySelectorAll('[data-a-target="report-button-report-button"]')];
}

// «Нецікаво» — перша кнопка того самого меню, що й «Поскаржитись», розташована перед роздільником.
// Порядок пунктів не залежить від мови інтерфейсу.
function findNotInterestedInOpenMenu() {
  const reports = findReportButtons();
  if (reports.length !== 1) return null;
  const report = reports[0];

  let root = report.parentElement;
  while (root && !(root.querySelector('[role="separator"]') && root.querySelectorAll('button').length > 1)) {
    root = root.parentElement;
  }
  if (!root) return null;

  const separator = root.querySelector('[role="separator"]');
  const first = [...root.querySelectorAll('button')].find((b) => b !== report && !report.contains(b));
  if (!first || !(first.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
  return first;
}

// На картках категорій Twitch може не показувати channel report-button.
// У цьому menu-контейнері пункт «Не цікавить» стоїть перед роздільником.
function findNotInterestedInCategoryOpenMenu() {
  const roots = [
    ...document.querySelectorAll(
      '[role="menu"], [role="dialog"], [data-a-target*="popover"], [data-a-target*="menu"]'
    )
  ];
  for (const root of roots) {
    const buttons = [...root.querySelectorAll('button')].filter((button) =>
      button.offsetParent !== null
    );
    if (!buttons.length) continue;
    const separator = root.querySelector('[role="separator"]');
    if (separator) {
      const beforeSeparator = buttons.find((button) =>
        button.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING
      );
      if (beforeSeparator) return beforeSeparator;
    }
    if (buttons.length === 1) return buttons[0];
  }
  return null;
}

// Найближчий контейнер із власним прокручуванням (якщо сторінка прокручується не через window).
function getScrollParent(el) {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}

function captureScrollPosition(el) {
  const scrollParent = getScrollParent(el);
  return {
    href: location.href,
    x: window.scrollX,
    y: window.scrollY,
    scrollParent,
    scrollTop: scrollParent?.scrollTop || 0
  };
}

function restoreScrollPosition(saved, since) {
  if (location.href !== saved.href || lastUserScrollAt > since) return;
  if (window.scrollX !== saved.x || window.scrollY !== saved.y) {
    const rootScroller = document.scrollingElement;
    if (rootScroller) {
      rootScroller.scrollLeft = saved.x;
      rootScroller.scrollTop = saved.y;
    } else {
      window.scrollTo(saved.x, saved.y);
    }
  }
  if (saved.scrollParent?.isConnected && saved.scrollParent.scrollTop !== saved.scrollTop) {
    saved.scrollParent.scrollTop = saved.scrollTop;
  }
}

function keepScrollPosition(saved, since, duration = 1500) {
  [50, 200, 500, duration].forEach((delay) => {
    setTimeout(() => {
      if (location.href !== saved.href || lastUserScrollAt > since) return;
      restoreScrollPosition(saved, since);
    }, delay);
  });
}

async function markNotInterested(card) {
  if (!autoNotInterestedEnabled || !card.isConnected || !card.dataset.tagBlockedKey) return;
  if (card.dataset.ttbManualAction === '1') {
    delete card.dataset.ttbNotInterested;
    return 'done';
  }
  if (globalThis.TTB_CARD_MENU?.isOpen()) return 'interrupted';
  if (!isRecommendationPage()) {
    delete card.dataset.ttbNotInterested;
    return;
  }

  const action = card.dataset.tagBlockedAction;
  if (!autoNotInterestedFor[action]) {
    // Цей тип блоку не вибрано: знімаємо позначку, щоб картку можна було обробити пізніше.
    delete card.dataset.ttbNotInterested;
    return;
  }

  const trigger = findMoreButton(card);
  if (!trigger) {
    debugLog('Кнопку «⋮» не знайдено на картці');
    return;
  }
  // Якщо вже відкрито чуже меню, не чіпаємо його: не знаємо, чия це картка.
  if (findReportButtons().length) return;
  if (performance.now() - lastUserScrollAt < 500) return 'interrupted';

  const savedScroll = captureScrollPosition(card);
  const since = performance.now();
  let interrupted = false;
  keepScrollPosition(savedScroll, since);
  trigger.click();
  restoreScrollPosition(savedScroll, since);

  for (let i = 0; i < 10; i++) {
    await sleep(150);
    if (location.href !== savedScroll.href) {
      interrupted = true;
      break;
    }
    // Користувач сам щось робить: не втручаємось, а картку спробуємо пізніше.
    if (lastUserScrollAt > since) {
      interrupted = true;
      break;
    }
    // Наше меню не відкрилося: нічого натискати.
    if (trigger.getAttribute('aria-expanded') !== 'true') {
      debugLog('Меню «⋮» не відкрилося');
      break;
    }
    // Відкрите має бути рівно одне меню. Якщо їх кілька, не знаємо, яке наше.
    if (findReportButtons().length > 1) {
      debugLog('Відкрито кілька меню, пропускаємо');
      break;
    }
    const item = card.classList?.contains('game-card')
      ? findNotInterestedInCategoryOpenMenu()
      : findNotInterestedInOpenMenu();
    if (item) {
      item.click();
      restoreScrollPosition(savedScroll, since);
      return 'done';
    }
  }
  debugLog('Пункт «Нецікаво» не знайдено в меню');

  // Наше меню лишилося відкритим: закриваємо його тим самим кліком по кнопці.
  if (location.href === savedScroll.href && trigger.isConnected && trigger.getAttribute('aria-expanded') === 'true') {
    trigger.click();
    restoreScrollPosition(savedScroll, since);
  }
  return interrupted ? 'interrupted' : 'skipped';
}

// Час останнього скролу користувачем: тоді ми не втручаємось у позицію.
let lastUserScrollAt = 0;
['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((ev) =>
  window.addEventListener(ev, () => { lastUserScrollAt = performance.now(); }, { passive: true })
);

// Черга по одній картці за раз, щоб не клікати меню паралельно.
let notInterestedReady = false;
const deferredCards = [];

function enqueueNotInterested(card) {
  notInterestedPending += 1;
  notInterestedQueue = notInterestedQueue
    .then(() => markNotInterested(card))
    .then((result) => {
      // Якщо користувач заважав, спробуємо картку ще кілька разів, коли він перестане взаємодіяти.
      const tries = Number(card.dataset.ttbNiTries) || 0;
      if (result === 'interrupted' && tries < 3) {
        card.dataset.ttbNiTries = String(tries + 1);
        delete card.dataset.ttbNotInterested;
        setTimeout(() => queueNotInterested(card), 2500);
      }
    })
    .catch(() => {})
    .then(() => {
      notInterestedPending -= 1;
      return sleep(1200);
    });
}

function queueNotInterested(card) {
  if (!autoNotInterestedEnabled || !isRecommendationPage()) return;
  if (card.dataset.ttbManualAction === '1') {
    delete card.dataset.ttbNotInterested;
    return;
  }
  if (card.dataset.ttbNotInterested) return;
  card.dataset.ttbNotInterested = '1';
  if (!notInterestedReady) {
    // Поки сторінка вантажиться, Twitch ще не підвантажив рекомендації: чекаємо.
    deferredCards.push(card);
    return;
  }
  if (notInterestedPending >= NOT_INTERESTED_MAX_PENDING) {
    debugLog('Черга «Нецікаво» заповнена, картку пропущено');
    delete card.dataset.ttbNotInterested;
    return;
  }
  enqueueNotInterested(card);
}

// Коли перемикач увімкнули, картки, які вже приховано раніше, теж треба обробити:
// інакше вони так і лишаться порожніми слотами, бо Twitch їх не замінить.
function catchUpNotInterested() {
  document.querySelectorAll('[data-ttb-hidden="1"]').forEach((wrapper) => {
    const card = wrapper._ttbCard;
    if (card && card.isConnected && card.dataset.tagBlockedKey) queueNotInterested(card);
  });
}

// Старт черги після повного завантаження сторінки і невеликої паузи, щоб Twitch встиг стабілізуватися.
function waitForPageReady() {
  const start = () =>
    setTimeout(() => {
      notInterestedReady = true;
      for (const card of deferredCards.splice(0)) enqueueNotInterested(card);
    }, 3000);

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

