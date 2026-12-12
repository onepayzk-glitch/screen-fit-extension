const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Storage = require('../extension/src/shared/storage.js');
const LayoutMath = require('../extension/src/shared/layout-math.js');

const EXTENSION_DIR = path.resolve(__dirname, '../extension');

test('manifest.json is valid MV3 and all referenced files exist', () => {
  const manifestPath = path.join(EXTENSION_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.action && manifest.action.default_popup);
  assert.ok(manifest.background && manifest.background.service_worker);
  assert.ok(manifest.options_ui && manifest.options_ui.page);
  assert.ok(manifest.commands && manifest.commands['toggle-site-adapt']);

  const pathsToCheck = [
    manifest.action.default_popup,
    manifest.options_ui.page,
    manifest.background.service_worker,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action.default_icon || {}),
  ];

  for (const cs of manifest.content_scripts || []) {
    for (const f of cs.js || []) pathsToCheck.push(f);
    for (const f of cs.css || []) pathsToCheck.push(f);
  }

  for (const rel of pathsToCheck) {
    const abs = path.join(EXTENSION_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing referenced asset: ${rel}`);
  }
});

test('host normalization and URL extraction', () => {
  assert.equal(Storage.normalizeHost('WWW.Example.COM'), 'example.com');
  assert.equal(Storage.extractHostFromUrl('https://www.news.ycombinator.com/item?id=1'), 'news.ycombinator.com');
  assert.equal(Storage.extractHostFromUrl('http://localhost:3000/test'), 'localhost');
  assert.equal(Storage.extractHostFromUrl('chrome://extensions'), '');
  assert.equal(Storage.extractHostFromUrl('about:blank'), '');
});

test('per-site rule resolution, presets, and sanitization', () => {
  const config = Storage.sanitizeConfig({
    defaults: {
      globalEnabled: true,
      mode: 'auto',
      fitMediaAndTables: true,
      minFontSize: 14,
      maxReadableWidth: 1160,
    },
    siteRules: {
      'www.legacy-erp.com': { enabled: true, mode: 'scale', customScale: 0.75 },
      'disabled.org': { enabled: false },
    },
  });

  const normalSite = Storage.resolveSettingsForHost(config, 'docs.python.org');
  assert.equal(normalSite.enabled, true);
  assert.equal(normalSite.effectiveMode, 'auto');
  assert.equal(normalSite.hasSiteOverride, false);
  assert.equal(normalSite.minFontSize, 14);

  const legacySite = Storage.resolveSettingsForHost(config, 'legacy-erp.com');
  assert.equal(legacySite.enabled, true);
  assert.equal(legacySite.effectiveMode, 'scale');
  assert.equal(legacySite.customScale, 0.75);
  assert.equal(legacySite.hasSiteOverride, true);

  const disabledSite = Storage.resolveSettingsForHost(config, 'disabled.org');
  assert.equal(disabledSite.enabled, false);
  assert.equal(disabledSite.effectiveMode, 'off');

  assert.ok(Storage.SCENE_PRESETS.balanced);
  assert.ok(Storage.SCENE_PRESETS.legacy);
  assert.ok(Storage.SCENE_PRESETS.ultrawide);
  assert.ok(Storage.SCENE_PRESETS.split);
});

test('breakpoint tier resolution switches strategy by viewport width and respects site overrides', () => {
  const config = Storage.sanitizeConfig({
    defaults: {
      globalEnabled: true,
      mode: 'auto',
      minFontSize: 0,
      maxReadableWidth: 0,
    },
    breakpoints: {
      enabled: true,
      narrowMaxWidth: 768,
      wideMinWidth: 1601,
      narrow: { mode: 'scale', minFontSize: 14, maxReadableWidth: 0 },
      standard: { mode: 'auto', minFontSize: 0, maxReadableWidth: 0 },
      wide: { mode: 'reflow', minFontSize: 15, maxReadableWidth: 1160 },
    },
    siteRules: {
      'pinned.example.com': { mode: 'reflow', maxReadableWidth: 960 },
    },
  });

  const narrow = Storage.resolveSettingsForHost(config, 'blog.example.com', 540);
  assert.equal(narrow.activeTier, 'narrow');
  assert.equal(narrow.effectiveMode, 'scale');
  assert.equal(narrow.minFontSize, 14);

  const standard = Storage.resolveSettingsForHost(config, 'blog.example.com', 1280);
  assert.equal(standard.activeTier, 'standard');
  assert.equal(standard.effectiveMode, 'auto');
  assert.equal(standard.maxReadableWidth, 0);

  const wide = Storage.resolveSettingsForHost(config, 'blog.example.com', 2560);
  assert.equal(wide.activeTier, 'wide');
  assert.equal(wide.effectiveMode, 'reflow');
  assert.equal(wide.maxReadableWidth, 1160);
  assert.equal(wide.minFontSize, 15);

  // Explicit per-site rule still overrides breakpoint tier
  const pinned = Storage.resolveSettingsForHost(config, 'pinned.example.com', 540);
  assert.equal(pinned.effectiveMode, 'reflow');
  assert.equal(pinned.maxReadableWidth, 960);
});

test('storage sync + local mirror and JSON export/import', async () => {
  const localMem = {};
  const syncMem = {};

  globalThis.browser = {
    storage: {
      local: {
        async get(key) {
          return { [key]: localMem[key] };
        },
        async set(obj) {
          Object.assign(localMem, obj);
        },
      },
      sync: {
        async get(key) {
          return { [key]: syncMem[key] };
        },
        async set(obj) {
          Object.assign(syncMem, obj);
        },
      },
    },
  };
  delete globalThis.chrome;

  await Storage.updateDefaults({ mode: 'reflow', minFontSize: 15 });
  await Storage.updateBreakpoints({ enabled: true, narrowMaxWidth: 800 });
  await Storage.updateSiteRule('www.example.com', { enabled: true, mode: 'scale', customScale: 0.8 });

  assert.ok(localMem[Storage.STORAGE_KEY]);
  assert.ok(syncMem[Storage.STORAGE_KEY]);

  const exported = await Storage.exportConfigJson();
  // Simulate another browser instance importing the config
  delete localMem[Storage.STORAGE_KEY];
  delete syncMem[Storage.STORAGE_KEY];
  const imported = await Storage.importConfigJson(exported);
  assert.equal(imported.defaults.mode, 'reflow');
  assert.equal(imported.breakpoints.enabled, true);
  assert.equal(imported.breakpoints.narrowMaxWidth, 800);
  assert.equal(imported.siteRules['example.com'].customScale, 0.8);

  await Storage.clearSiteRule('example.com');
  const afterClear = await Storage.loadConfig();
  assert.equal(afterClear.siteRules['example.com'], undefined);

  delete globalThis.browser;

  // Test Chrome callback API without sync
  const chromeMem = {};
  globalThis.chrome = {
    storage: {
      local: {
        get(key, cb) {
          cb({ [key]: chromeMem[key] });
        },
        set(obj, cb) {
          Object.assign(chromeMem, obj);
          cb();
        },
      },
    },
  };
  await Storage.updateDefaults({ globalEnabled: false });
  const chromeLoaded = await Storage.loadConfig();
  assert.equal(chromeLoaded.defaults.globalEnabled, false);
  delete globalThis.chrome;
});

test('scale ratio and adaptive strategy selection', () => {
  assert.deepEqual(
    LayoutMath.chooseStrategy({
      effectiveMode: 'auto',
      viewportWidth: 420,
      initialContentWidth: 420,
      postReflowContentWidth: 420,
    }),
    { strategy: 'none', scaleRatio: 1 }
  );

  assert.deepEqual(
    LayoutMath.chooseStrategy({
      effectiveMode: 'auto',
      viewportWidth: 420,
      initialContentWidth: 900,
      postReflowContentWidth: 420,
    }),
    { strategy: 'reflow', scaleRatio: 1 }
  );

  const scaled = LayoutMath.chooseStrategy({
    effectiveMode: 'auto',
    viewportWidth: 480,
    initialContentWidth: 1200,
    postReflowContentWidth: 1180,
  });
  assert.equal(scaled.strategy, 'scale');
  assert.equal(scaled.scaleRatio, Number(((480 - 2) / 1200).toFixed(3)));

  assert.deepEqual(
    LayoutMath.chooseStrategy({
      effectiveMode: 'auto',
      viewportWidth: 2560,
      initialContentWidth: 2560,
      postReflowContentWidth: 2560,
      maxReadableWidth: 1160,
    }),
    { strategy: 'reflow', scaleRatio: 1 }
  );

  assert.deepEqual(
    LayoutMath.chooseStrategy({
      effectiveMode: 'off',
      viewportWidth: 390,
      initialContentWidth: 1200,
      postReflowContentWidth: 1200,
    }),
    { strategy: 'none', scaleRatio: 1 }
  );
});
