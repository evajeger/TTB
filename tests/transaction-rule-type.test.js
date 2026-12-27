const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function createTransaction(initialState) {
  let state = structuredClone(initialState);
  let onMessage;
  const browser = {
    storage: {
      local: {
        async get(keys) {
          return Object.fromEntries(keys.filter((key) => key in state).map((key) => [key, state[key]]));
        },
        async set(values) {
          state = { ...state, ...structuredClone(values) };
        }
      }
    },
    runtime: {
      onMessage: {
        addListener(listener) {
          onMessage = listener;
        }
      },
      onStartup: { addListener() {} }
    }
  };
  const context = vm.createContext({
    browser,
    TTB_I18N: { MANUAL_REASON_LEGACY: 'manual', isManualReason: (value) => value === 'manual' },
    TTB_CONTEXT_MENUS: { setup() {} },
    console
  });
  for (const file of ['transaction-rules.js', 'transactions.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'src/background', file), 'utf8'), context, { filename: file });
  }

  return {
    get state() {
      return state;
    },
    async invoke(name, args) {
      return new Promise((resolve) => {
        onMessage({ type: 'TTB_TX', name, args }, {}, resolve);
      });
    }
  };
}

function loadCategoryDetails(search) {
  const context = vm.createContext({
    browser: {},
    location: { search },
    URLSearchParams,
    document: { getElementById: () => ({}) },
    TTB_I18N: {
      MANUAL_REASON_LEGACY: 'manual decision',
      detectDefaultLang: () => 'en',
      isManualReason: (value) => value === 'manual decision'
    }
  });
  vm.runInContext(
    fs.readFileSync(path.join(root, 'src/pages/tags/tag-state.js'), 'utf8'),
    context,
    { filename: 'tag-state.js' }
  );
  return context;
}

test('moving a tag to a category clears tag-only bans and tag-specific settings', async () => {
  const tx = createTransaction({
    blockedTagStats: {
      warframe: { label: 'Warframe', count: 4, mode: 'ban' },
      other: { label: 'Other', count: 2, mode: 'ignore' }
    },
    blockedTags: ['warframe', 'other'],
    blockedCategories: {},
    bannedChannels: ['streamer'],
    blockedLogs: [
      { channel: 'streamer', tag: 'warframe', action: 'ban', blockedAt: 1 },
      { channel: 'someone-else', tag: 'other', action: 'ignore', blockedAt: 2 }
    ],
    partialTags: ['warframe', 'other'],
    partialCategories: ['existing-category'],
    notifySettings: {
      mutedTags: ['warframe', 'other'],
      mutedCategories: ['existing-category'],
      show: true
    }
  });

  const response = await tx.invoke('moveRuleType', { key: 'Warframe', from: 'tag', to: 'category' });

  assert.equal(response.ok, true);
  assert.equal(response.result.moved, true);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedTagStats)), {
    other: { label: 'Other', count: 2, mode: 'ignore' }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedCategories)), {
    warframe: { label: 'Warframe', mode: 'ban', count: 4 }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.bannedChannels)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.partialTags)), ['other']);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.partialCategories)), ['existing-category', 'warframe']);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.notifySettings)), {
    mutedTags: ['other'],
    mutedCategories: ['existing-category', 'warframe'],
    show: true
  });
  assert.equal(tx.state.blockedLogs.some((entry) => entry.tag === 'warframe'), false);
  assert.equal(tx.state.blockedLogs.some((entry) => entry.tag === 'other'), true);
});

test('moving a category to a tag removes its category-only bans and retains other ban reasons', async () => {
  const tx = createTransaction({
    blockedTagStats: {},
    blockedTags: [],
    blockedCategories: { game: { label: 'Game', mode: 'ban', count: 12 } },
    bannedChannels: ['category-only', 'also-tagged'],
    partialCategories: ['game'],
    notifySettings: { mutedCategories: ['game'] },
    blockedLogs: [
      { channel: 'category-only', tag: 'game', source: 'category', action: 'ban', blockedAt: 1 },
      { channel: 'also-tagged', tag: 'game', source: 'category', action: 'ban', blockedAt: 2 },
      { channel: 'also-tagged', tag: 'other', action: 'ban', blockedAt: 3 }
    ]
  });

  const response = await tx.invoke('moveRuleType', { key: 'game', from: 'category', to: 'tag' });

  assert.equal(response.ok, true);
  assert.equal(response.result.moved, true);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedTagStats)), {
    game: { label: 'Game', count: 12, mode: 'ban' }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedCategories)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.partialCategories)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.partialTags)), ['game']);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.notifySettings)), {
    mutedCategories: [],
    mutedTags: ['game']
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.bannedChannels)), ['also-tagged']);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedLogs)), [
    { channel: 'also-tagged', tag: 'other', action: 'ban', blockedAt: 3 }
  ]);
});

test('moving a rule fails without changing storage when the destination already has that rule', async () => {
  const tx = createTransaction({
    blockedTagStats: { game: { label: 'Game tag', count: 1, mode: 'ignore' } },
    blockedTags: ['game'],
    blockedCategories: { game: { label: 'Game category', mode: 'ban' } },
    bannedChannels: [],
    blockedLogs: []
  });
  const before = JSON.stringify(tx.state);

  const response = await tx.invoke('moveRuleType', { key: 'game', from: 'tag', to: 'category' });

  assert.deepEqual(JSON.parse(JSON.stringify(response)), {
    ok: true,
    result: { moved: false, reason: 'exists' }
  });
  assert.equal(JSON.stringify(tx.state), before);
});

test('category block counts accumulate and legacy counts sync from the retained log', async () => {
  const tx = createTransaction({
    blockedCategories: {
      existing: { label: 'Existing', mode: 'ignore', count: 3 },
      legacy: { label: 'Legacy', mode: 'ban' }
    },
    blockedLogs: [
      { channel: 'one', tag: 'legacy', source: 'category', action: 'ban', blockedAt: 1 },
      { channel: 'one', tag: 'legacy', source: 'category', action: 'ban', blockedAt: 2 },
      { channel: 'two', tag: 'legacy', source: 'category', action: 'ignore', blockedAt: 3 },
      { channel: 'three', tag: 'legacy', source: 'category', action: 'ignore', blockedAt: 4 }
    ]
  });

  const updated = await tx.invoke('applyDeltas', {
    categoryIncrements: { existing: 2 },
    logs: [],
    bans: []
  });
  assert.equal(updated.ok, true);
  assert.equal(tx.state.blockedCategories.existing.count, 5);

  const synced = await tx.invoke('syncCategoryCounts', {});
  assert.equal(synced.ok, true);
  assert.equal(tx.state.blockedCategories.legacy.count, 3);
  await tx.invoke('syncCategoryCounts', {});
  assert.equal(tx.state.blockedCategories.legacy.count, 3);
});

test('clearing the whole list resets tag and category block counts', async () => {
  const tx = createTransaction({
    blockedTagStats: {
      common: { label: 'Common', count: 24, mode: 'ignore' },
      rare: { label: 'Rare', count: 1, mode: 'ban' }
    },
    blockedTags: ['common', 'rare'],
    blockedCategories: {
      game: { label: 'Game', count: 13, mode: 'ignore' }
    },
    bannedChannels: ['streamer'],
    blockedLogs: [
      { channel: 'streamer', tag: 'rare', action: 'ban', blockedAt: 1 },
      { channel: 'another', tag: 'game', source: 'category', action: 'ignore', blockedAt: 2 }
    ]
  });

  const response = await tx.invoke('clearScope', { tagKey: null, type: 'all' });

  assert.equal(response.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedTagStats)), {
    common: { label: 'Common', count: 0, mode: 'ignore' },
    rare: { label: 'Rare', count: 0, mode: 'ban' }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedCategories)), {
    game: { label: 'Game', mode: 'ignore', count: 0 }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedLogs)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.bannedChannels)), []);
});

test('clearing one tag resets only that tag count', async () => {
  const tx = createTransaction({
    blockedTagStats: {
      common: { label: 'Common', count: 24, mode: 'ignore' },
      rare: { label: 'Rare', count: 1, mode: 'ban' }
    },
    blockedTags: ['common', 'rare'],
    blockedCategories: {
      game: { label: 'Game', count: 13, mode: 'ignore' }
    },
    bannedChannels: [],
    blockedLogs: [{ channel: 'streamer', tag: 'common', action: 'ignore', blockedAt: 1 }]
  });

  await tx.invoke('clearScope', { tagKey: 'common', type: 'all' });

  assert.equal(tx.state.blockedTagStats.common.count, 0);
  assert.equal(tx.state.blockedTagStats.rare.count, 1);
  assert.equal(tx.state.blockedCategories.game.count, 13);
});

test('category details do not synthesize unrelated manual bans without timestamps', () => {
  const context = loadCategoryDetails('?category=game');
  const rows = vm.runInContext(`normalizeEntries(
    [{ channel: 'category-channel', tag: 'game', source: 'category', action: 'ban', blockedAt: 123 }],
    new Set(['category-channel', 'manual-channel'])
  )`, context);

  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [{
    channel: 'category-channel',
    tag: 'game',
    action: 'ban',
    blockedAt: 123,
    hits: 1,
    source: 'category'
  }]);
});

test('category partial matching and muted notifications are type-specific', () => {
  const context = vm.createContext({
    browser: {},
    TTB_I18N: { detectDefaultLang: () => 'en' },
    extractCategoryTexts: (card) => card
  });
  vm.runInContext(
    fs.readFileSync(path.join(root, 'src/content/state.js'), 'utf8'),
    context,
    { filename: 'state.js' }
  );
  const matches = vm.runInContext(`(() => {
    categoryMap = { 'final fantasy': { mode: 'ignore' } };
    partialCategorySet = new Set(['final fantasy']);
    notifySettings = normalizeNotifySettings({ mutedCategories: ['final fantasy'] });
    return {
      match: findMatchingCategoryKey(['final fantasy xiv']),
      categoryNotify: shouldNotify('ignore', 'final fantasy', 'category'),
      tagNotify: shouldNotify('ignore', 'final fantasy', 'tag')
    };
  })()`, context);

  assert.deepEqual(JSON.parse(JSON.stringify(matches)), {
    match: 'final fantasy',
    categoryNotify: false,
    tagNotify: true
  });
});

test('removing a category rule also removes its partial and notification preferences', async () => {
  const tx = createTransaction({
    blockedCategories: { game: { label: 'Game', mode: 'ignore', count: 2 } },
    partialCategories: ['game', 'other'],
    notifySettings: { mutedCategories: ['game', 'other'], mutedTags: ['keep'] },
    blockedLogs: []
  });

  const response = await tx.invoke('removeCategoryRule', { key: 'game' });

  assert.equal(response.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.blockedCategories)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.partialCategories)), ['other']);
  assert.deepEqual(JSON.parse(JSON.stringify(tx.state.notifySettings)), {
    mutedCategories: ['other'],
    mutedTags: ['keep']
  });
});
