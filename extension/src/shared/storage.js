/**
 * Cross-browser storage, breakpoint resolution, scene presets, and sync mirror
 * for Chrome & Safari MV3.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ScreenFitStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_SETTINGS = Object.freeze({
    globalEnabled: true,
    mode: 'auto', // 'auto' | 'reflow' | 'scale' | 'off'
    fitMediaAndTables: true,
    minFontSize: 0, // 0 = disabled, or 12..18 px
    maxReadableWidth: 0, // 0 = disabled, or 960 / 1160 / 1360 px
    customScale: 0, // 0 = auto-compute, or 0.35..1.5
  });

  const DEFAULT_BREAKPOINTS = Object.freeze({
    enabled: false,
    narrowMaxWidth: 768,
    wideMinWidth: 1601,
    narrow: Object.freeze({
      mode: 'auto',
      fitMediaAndTables: true,
      minFontSize: 14,
      maxReadableWidth: 0,
      customScale: 0,
    }),
    standard: Object.freeze({
      mode: 'auto',
      fitMediaAndTables: true,
      minFontSize: 0,
      maxReadableWidth: 0,
      customScale: 0,
    }),
    wide: Object.freeze({
      mode: 'reflow',
      fitMediaAndTables: true,
      minFontSize: 15,
      maxReadableWidth: 1160,
      customScale: 0,
    }),
  });

  const SCENE_PRESETS = Object.freeze({
    balanced: Object.freeze({
      id: 'balanced',
      label: '均衡自动',
      patch: Object.freeze({
        enabled: true,
        mode: 'auto',
        fitMediaAndTables: true,
        minFontSize: 0,
        maxReadableWidth: 0,
        customScale: 0,
      }),
    }),
    legacy: Object.freeze({
      id: 'legacy',
      label: '老旧后台缩放',
      patch: Object.freeze({
        enabled: true,
        mode: 'scale',
        fitMediaAndTables: true,
        minFontSize: 0,
        maxReadableWidth: 0,
        customScale: 0,
      }),
    }),
    ultrawide: Object.freeze({
      id: 'ultrawide',
      label: '超宽屏阅读',
      patch: Object.freeze({
        enabled: true,
        mode: 'reflow',
        fitMediaAndTables: true,
        minFontSize: 15,
        maxReadableWidth: 1160,
        customScale: 0,
      }),
    }),
    split: Object.freeze({
      id: 'split',
      label: '分屏防溢出',
      patch: Object.freeze({
        enabled: true,
        mode: 'reflow',
        fitMediaAndTables: true,
        minFontSize: 14,
        maxReadableWidth: 0,
        customScale: 0,
      }),
    }),
  });

  const STORAGE_KEY = 'screenfit_config_v1';
  const MAX_SYNC_BYTES = 7500;

  function getExtensionApi() {
    if (typeof globalThis.browser !== 'undefined' && globalThis.browser.storage) {
      return globalThis.browser;
    }
    if (typeof globalThis.chrome !== 'undefined' && globalThis.chrome.storage) {
      return globalThis.chrome;
    }
    return null;
  }

  function sanitizeSettings(raw, fallback = DEFAULT_SETTINGS) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validModes = ['auto', 'reflow', 'scale', 'off'];
    const mode = validModes.includes(src.mode) ? src.mode : fallback.mode;
    const minFontSize =
      src.minFontSize !== undefined && Number.isFinite(Number(src.minFontSize))
        ? Math.max(0, Math.min(24, Number(src.minFontSize)))
        : fallback.minFontSize;
    const maxReadableWidth =
      src.maxReadableWidth !== undefined && Number.isFinite(Number(src.maxReadableWidth))
        ? Math.max(0, Math.min(2400, Number(src.maxReadableWidth)))
        : fallback.maxReadableWidth;
    const customScale =
      src.customScale !== undefined && Number.isFinite(Number(src.customScale))
        ? Math.max(0, Math.min(2, Number(src.customScale)))
        : fallback.customScale;

    return {
      globalEnabled:
        typeof src.globalEnabled === 'boolean' ? src.globalEnabled : fallback.globalEnabled,
      mode,
      fitMediaAndTables:
        typeof src.fitMediaAndTables === 'boolean'
          ? src.fitMediaAndTables
          : fallback.fitMediaAndTables,
      minFontSize,
      maxReadableWidth,
      customScale,
    };
  }

  function sanitizeTier(raw, fallback) {
    const clean = sanitizeSettings(raw, { ...DEFAULT_SETTINGS, ...fallback });
    return {
      mode: clean.mode,
      fitMediaAndTables: clean.fitMediaAndTables,
      minFontSize: clean.minFontSize,
      maxReadableWidth: clean.maxReadableWidth,
      customScale: clean.customScale,
    };
  }

  function sanitizeBreakpoints(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const narrowMaxWidth =
      src.narrowMaxWidth !== undefined && Number.isFinite(Number(src.narrowMaxWidth))
        ? Math.max(320, Math.min(1200, Math.round(Number(src.narrowMaxWidth))))
        : DEFAULT_BREAKPOINTS.narrowMaxWidth;
    const wideMinWidthRaw =
      src.wideMinWidth !== undefined && Number.isFinite(Number(src.wideMinWidth))
        ? Math.max(1000, Math.min(3200, Math.round(Number(src.wideMinWidth))))
        : DEFAULT_BREAKPOINTS.wideMinWidth;
    const wideMinWidth = Math.max(narrowMaxWidth + 200, wideMinWidthRaw);

    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_BREAKPOINTS.enabled,
      narrowMaxWidth,
      wideMinWidth,
      narrow: sanitizeTier(src.narrow, DEFAULT_BREAKPOINTS.narrow),
      standard: sanitizeTier(src.standard, DEFAULT_BREAKPOINTS.standard),
      wide: sanitizeTier(src.wide, DEFAULT_BREAKPOINTS.wide),
    };
  }

  function normalizeHost(hostname) {
    if (!hostname || typeof hostname !== 'string') return '';
    return hostname.trim().toLowerCase().replace(/^www\./, '');
  }

  function extractHostFromUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return '';
      }
      return normalizeHost(parsed.hostname);
    } catch {
      return '';
    }
  }

  function sanitizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const defaults = sanitizeSettings(src.defaults);
    const breakpoints = sanitizeBreakpoints(src.breakpoints);
    const siteRules = {};
    if (src.siteRules && typeof src.siteRules === 'object') {
      for (const [host, rule] of Object.entries(src.siteRules)) {
        const cleanHost = normalizeHost(host);
        if (!cleanHost || !rule || typeof rule !== 'object') continue;
        siteRules[cleanHost] = {
          ...(typeof rule.enabled === 'boolean' ? { enabled: rule.enabled } : {}),
          ...(rule.mode ? { mode: sanitizeSettings({ mode: rule.mode }).mode } : {}),
          ...(typeof rule.fitMediaAndTables === 'boolean'
            ? { fitMediaAndTables: rule.fitMediaAndTables }
            : {}),
          ...(rule.minFontSize !== undefined
            ? { minFontSize: sanitizeSettings({ minFontSize: rule.minFontSize }).minFontSize }
            : {}),
          ...(rule.maxReadableWidth !== undefined
            ? {
                maxReadableWidth: sanitizeSettings({
                  maxReadableWidth: rule.maxReadableWidth,
                }).maxReadableWidth,
              }
            : {}),
          ...(rule.customScale !== undefined
            ? { customScale: sanitizeSettings({ customScale: rule.customScale }).customScale }
            : {}),
        };
      }
    }
    return {
      defaults,
      breakpoints,
      siteRules,
      syncEnabled: typeof src.syncEnabled === 'boolean' ? src.syncEnabled : true,
    };
  }

  function detectBreakpointTier(breakpoints, viewportWidth) {
    if (!breakpoints || !breakpoints.enabled || !viewportWidth || viewportWidth <= 0) {
      return null;
    }
    if (viewportWidth <= breakpoints.narrowMaxWidth) {
      return 'narrow';
    }
    if (viewportWidth >= breakpoints.wideMinWidth) {
      return 'wide';
    }
    return 'standard';
  }

  function resolveSettingsForHost(config, hostname, viewportWidth = 0) {
    const cleanConfig = sanitizeConfig(config);
    const host = normalizeHost(hostname);
    const siteRule = host ? cleanConfig.siteRules[host] || null : null;
    const activeTier = detectBreakpointTier(cleanConfig.breakpoints, viewportWidth);
    const tierPatch = activeTier ? cleanConfig.breakpoints[activeTier] : null;

    const merged = {
      ...cleanConfig.defaults,
      ...(tierPatch || {}),
      ...(siteRule || {}),
    };

    const siteEnabled =
      siteRule && typeof siteRule.enabled === 'boolean'
        ? siteRule.enabled
        : cleanConfig.defaults.globalEnabled;

    const effectiveMode = siteEnabled ? merged.mode : 'off';

    return {
      ...merged,
      enabled: siteEnabled && effectiveMode !== 'off',
      effectiveMode,
      hasSiteOverride: Boolean(siteRule && Object.keys(siteRule).length > 0),
      activeTier,
      breakpointsEnabled: cleanConfig.breakpoints.enabled,
      host,
    };
  }

  function storageGet(area, key) {
    return new Promise((resolve) => {
      try {
        const result = area.get(key, (items) => {
          resolve(items || {});
        });
        if (result && typeof result.then === 'function') {
          result.then((items) => resolve(items || {})).catch(() => resolve({}));
        }
      } catch {
        resolve({});
      }
    });
  }

  function storageSet(area, payload) {
    return new Promise((resolve) => {
      try {
        const result = area.set(payload, () => resolve(true));
        if (result && typeof result.then === 'function') {
          result.then(() => resolve(true)).catch(() => resolve(false));
        }
      } catch {
        resolve(false);
      }
    });
  }

  async function loadConfig() {
    const api = getExtensionApi();
    if (!api || !api.storage) {
      return sanitizeConfig({});
    }

    let localItems = {};
    if (api.storage.local) {
      localItems = await storageGet(api.storage.local, STORAGE_KEY);
    }
    const localCfg = localItems[STORAGE_KEY];

    if (api.storage.sync && (!localCfg || localCfg.syncEnabled !== false)) {
      const syncItems = await storageGet(api.storage.sync, STORAGE_KEY);
      if (syncItems[STORAGE_KEY]) {
        return sanitizeConfig(syncItems[STORAGE_KEY]);
      }
    }

    return sanitizeConfig(localCfg);
  }

  async function saveConfig(config) {
    const clean = sanitizeConfig(config);
    const api = getExtensionApi();
    if (api && api.storage) {
      if (api.storage.local) {
        await storageSet(api.storage.local, { [STORAGE_KEY]: clean });
      }
      if (clean.syncEnabled && api.storage.sync) {
        const payload = { [STORAGE_KEY]: clean };
        const byteSize = new TextEncoder().encode(JSON.stringify(payload)).length;
        if (byteSize <= MAX_SYNC_BYTES) {
          await storageSet(api.storage.sync, payload);
        }
      }
    }
    return clean;
  }

  async function updateDefaults(patch) {
    const current = await loadConfig();
    const next = {
      ...current,
      defaults: sanitizeSettings({ ...current.defaults, ...patch }),
    };
    return saveConfig(next);
  }

  async function updateBreakpoints(patch) {
    const current = await loadConfig();
    const next = {
      ...current,
      breakpoints: sanitizeBreakpoints({
        ...current.breakpoints,
        ...patch,
        narrow: { ...current.breakpoints.narrow, ...(patch.narrow || {}) },
        standard: { ...current.breakpoints.standard, ...(patch.standard || {}) },
        wide: { ...current.breakpoints.wide, ...(patch.wide || {}) },
      }),
    };
    return saveConfig(next);
  }

  async function updateSiteRule(hostname, patch) {
    const host = normalizeHost(hostname);
    if (!host) return loadConfig();
    const current = await loadConfig();
    const prevRule = current.siteRules[host] || {};
    const nextRule = { ...prevRule, ...patch };
    const next = {
      ...current,
      siteRules: {
        ...current.siteRules,
        [host]: nextRule,
      },
    };
    return saveConfig(next);
  }

  async function clearSiteRule(hostname) {
    const host = normalizeHost(hostname);
    const current = await loadConfig();
    if (!host || !current.siteRules[host]) return current;
    const nextRules = { ...current.siteRules };
    delete nextRules[host];
    return saveConfig({ ...current, siteRules: nextRules });
  }

  async function exportConfigJson() {
    const config = await loadConfig();
    return JSON.stringify(config, null, 2);
  }

  async function importConfigJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    return saveConfig(parsed);
  }

  return {
    DEFAULT_SETTINGS,
    DEFAULT_BREAKPOINTS,
    SCENE_PRESETS,
    STORAGE_KEY,
    MAX_SYNC_BYTES,
    getExtensionApi,
    sanitizeSettings,
    sanitizeBreakpoints,
    sanitizeConfig,
    normalizeHost,
    extractHostFromUrl,
    detectBreakpointTier,
    resolveSettingsForHost,
    loadConfig,
    saveConfig,
    updateDefaults,
    updateBreakpoints,
    updateSiteRule,
    clearSiteRule,
    exportConfigJson,
    importConfigJson,
  };
});
