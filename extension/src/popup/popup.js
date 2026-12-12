(function () {
  const Storage = globalThis.ScreenFitStorage;
  const api = Storage.getExtensionApi() || globalThis.browser || globalThis.chrome;

  const els = {
    openOptionsBtn: document.getElementById('open-options-btn'),
    siteEnabledToggle: document.getElementById('site-enabled-toggle'),
    currentHost: document.getElementById('current-host'),
    tierBadge: document.getElementById('tier-badge'),
    ruleBadge: document.getElementById('rule-badge'),
    statViewport: document.getElementById('stat-viewport'),
    statContent: document.getElementById('stat-content'),
    statStrategy: document.getElementById('stat-strategy'),
    presetButtons: Array.from(document.querySelectorAll('.preset-btn')),
    modeButtons: Array.from(document.querySelectorAll('.seg-btn')),
    scaleControl: document.getElementById('scale-control'),
    scaleReadout: document.getElementById('scale-readout'),
    customScaleRange: document.getElementById('custom-scale-range'),
    scaleAutoBtn: document.getElementById('scale-auto-btn'),
    breakpointsToggle: document.getElementById('breakpoints-toggle'),
    mediaFitToggle: document.getElementById('media-fit-toggle'),
    minFontSelect: document.getElementById('min-font-select'),
    maxWidthSelect: document.getElementById('max-width-select'),
    globalEnabledToggle: document.getElementById('global-enabled-toggle'),
    resetSiteBtn: document.getElementById('reset-site-btn'),
    reapplyBtn: document.getElementById('reapply-btn'),
  };

  const TIER_LABELS = {
    narrow: '窄屏档',
    standard: '常规档',
    wide: '超宽屏档',
  };

  let activeTab = null;
  let activeHost = '';

  function tabsQueryActive() {
    return new Promise((resolve) => {
      if (!api || !api.tabs || !api.tabs.query) return resolve(null);
      try {
        const res = api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          resolve(tabs && tabs[0] ? tabs[0] : null);
        });
        if (res && typeof res.then === 'function') {
          res.then((tabs) => resolve(tabs && tabs[0] ? tabs[0] : null)).catch(() => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  function sendTabMessage(tabId, message) {
    return new Promise((resolve) => {
      if (!api || !api.tabs || !api.tabs.sendMessage || !tabId) return resolve(null);
      try {
        const res = api.tabs.sendMessage(tabId, message, (response) => {
          if (api.runtime && api.runtime.lastError) {
            return resolve(null);
          }
          resolve(response || null);
        });
        if (res && typeof res.then === 'function') {
          res.then((response) => resolve(response || null)).catch(() => resolve(null));
        }
      } catch {
        resolve(null);
      }
    });
  }

  function formatStrategy(status) {
    if (!status) return '未检测';
    if (!status.enabled || status.effectiveMode === 'off') return '已关闭';
    if (status.appliedStrategy === 'scale') {
      const pct = Math.round((status.scaleRatio || 1) * 100);
      return `等比缩放 ${pct}%`;
    }
    if (status.appliedStrategy === 'reflow') {
      return `流式重排 (${status.fixedElementsCount || 0}处)`;
    }
    return '原生已适配';
  }

  function matchesPreset(resolved, presetPatch) {
    return (
      resolved.enabled === presetPatch.enabled &&
      resolved.mode === presetPatch.mode &&
      resolved.fitMediaAndTables === presetPatch.fitMediaAndTables &&
      Number(resolved.minFontSize) === Number(presetPatch.minFontSize) &&
      Number(resolved.maxReadableWidth) === Number(presetPatch.maxReadableWidth) &&
      Number(resolved.customScale) === Number(presetPatch.customScale)
    );
  }

  function renderSettings(config, tabStatus) {
    const viewportWidth = tabStatus ? tabStatus.viewportWidth : 0;
    const resolved = Storage.resolveSettingsForHost(config, activeHost, viewportWidth);

    els.currentHost.textContent = activeHost || '非网页标签页';
    els.ruleBadge.textContent = resolved.hasSiteOverride ? '站点规则' : '全局默认';
    els.ruleBadge.classList.toggle('custom', resolved.hasSiteOverride);

    if (resolved.activeTier && TIER_LABELS[resolved.activeTier]) {
      els.tierBadge.textContent = TIER_LABELS[resolved.activeTier];
      els.tierBadge.classList.remove('hidden');
    } else {
      els.tierBadge.classList.add('hidden');
    }

    els.siteEnabledToggle.disabled = !activeHost;
    els.siteEnabledToggle.checked = resolved.enabled;
    els.globalEnabledToggle.checked = config.defaults.globalEnabled;
    els.breakpointsToggle.checked = config.breakpoints.enabled;

    const activeMode = resolved.enabled ? resolved.mode : 'off';
    for (const btn of els.modeButtons) {
      btn.classList.toggle('active', btn.dataset.mode === activeMode);
      btn.disabled = !activeHost;
    }

    for (const btn of els.presetButtons) {
      const preset = Storage.SCENE_PRESETS[btn.dataset.preset];
      btn.classList.toggle('active', Boolean(preset && matchesPreset(resolved, preset.patch)));
    }

    const showScale = activeMode === 'scale' || resolved.customScale > 0;
    els.scaleControl.classList.toggle('hidden', !showScale);
    if (resolved.customScale > 0) {
      const pct = Math.round(resolved.customScale * 100);
      els.customScaleRange.value = String(pct);
      els.scaleReadout.textContent = `${pct}%`;
    } else {
      els.customScaleRange.value = '100';
      els.scaleReadout.textContent = '自动';
    }

    els.mediaFitToggle.checked = resolved.fitMediaAndTables;
    els.minFontSelect.value = String(resolved.minFontSize || 0);
    els.maxWidthSelect.value = String(resolved.maxReadableWidth || 0);
    els.resetSiteBtn.disabled = !activeHost || !resolved.hasSiteOverride;

    if (tabStatus) {
      els.statViewport.textContent = `${tabStatus.viewportWidth || '--'} px`;
      if (tabStatus.initialContentWidth && tabStatus.finalContentWidth) {
        els.statContent.textContent =
          tabStatus.initialContentWidth === tabStatus.finalContentWidth
            ? `${tabStatus.finalContentWidth} px`
            : `${tabStatus.initialContentWidth}→${tabStatus.finalContentWidth}`;
      } else {
        els.statContent.textContent = '--';
      }
      els.statStrategy.textContent = formatStrategy(tabStatus);
    } else {
      els.statViewport.textContent = '--';
      els.statContent.textContent = '--';
      els.statStrategy.textContent = activeHost ? '刷新页面生效' : '不支持此页面';
    }
  }

  async function syncUi(reapply = false) {
    const config = await Storage.loadConfig();
    let tabResponse = null;
    if (activeTab && activeHost) {
      tabResponse = await sendTabMessage(activeTab.id, {
        type: reapply ? 'SCREENFIT_REAPPLY' : 'SCREENFIT_GET_STATUS',
      });
    }
    renderSettings(config, tabResponse ? tabResponse.status : null);
  }

  async function applySitePatch(patch) {
    if (!activeHost) return;
    await Storage.updateSiteRule(activeHost, patch);
    await syncUi(true);
  }

  async function applyDefaultPatch(patch) {
    await Storage.updateDefaults(patch);
    await syncUi(true);
  }

  function openOptionsPage() {
    if (api && api.runtime && api.runtime.openOptionsPage) {
      api.runtime.openOptionsPage();
    } else if (api && api.tabs && api.tabs.create && api.runtime && api.runtime.getURL) {
      api.tabs.create({ url: api.runtime.getURL('src/options/options.html') });
    }
  }

  function bindEvents() {
    els.openOptionsBtn.addEventListener('click', openOptionsPage);

    els.siteEnabledToggle.addEventListener('change', async () => {
      const enabled = els.siteEnabledToggle.checked;
      const patch = enabled ? { enabled: true } : { enabled: false };
      if (enabled) {
        const cfg = await Storage.loadConfig();
        const cur = Storage.resolveSettingsForHost(cfg, activeHost);
        if (cur.mode === 'off') patch.mode = 'auto';
      }
      await applySitePatch(patch);
    });

    for (const btn of els.presetButtons) {
      btn.addEventListener('click', async () => {
        const preset = Storage.SCENE_PRESETS[btn.dataset.preset];
        if (!preset) return;
        if (activeHost) {
          await applySitePatch(preset.patch);
        } else {
          const { enabled, ...defaultsPatch } = preset.patch;
          await applyDefaultPatch({ globalEnabled: enabled, ...defaultsPatch });
        }
      });
    }

    for (const btn of els.modeButtons) {
      btn.addEventListener('click', async () => {
        const mode = btn.dataset.mode;
        if (mode === 'off') {
          await applySitePatch({ enabled: false, mode: 'off' });
        } else {
          await applySitePatch({ enabled: true, mode });
        }
      });
    }

    els.customScaleRange.addEventListener('input', () => {
      els.scaleReadout.textContent = `${els.customScaleRange.value}%`;
    });

    els.customScaleRange.addEventListener('change', async () => {
      const ratio = Number(els.customScaleRange.value) / 100;
      await applySitePatch({ enabled: true, mode: 'scale', customScale: ratio });
    });

    els.scaleAutoBtn.addEventListener('click', async () => {
      await applySitePatch({ customScale: 0 });
    });

    els.breakpointsToggle.addEventListener('change', async () => {
      await Storage.updateBreakpoints({ enabled: els.breakpointsToggle.checked });
      await syncUi(true);
    });

    els.mediaFitToggle.addEventListener('change', async () => {
      const patch = { fitMediaAndTables: els.mediaFitToggle.checked };
      if (activeHost) await applySitePatch(patch);
      else await applyDefaultPatch(patch);
    });

    els.minFontSelect.addEventListener('change', async () => {
      const patch = { minFontSize: Number(els.minFontSelect.value) };
      if (activeHost) await applySitePatch(patch);
      else await applyDefaultPatch(patch);
    });

    els.maxWidthSelect.addEventListener('change', async () => {
      const patch = { maxReadableWidth: Number(els.maxWidthSelect.value) };
      if (activeHost) await applySitePatch(patch);
      else await applyDefaultPatch(patch);
    });

    els.globalEnabledToggle.addEventListener('change', async () => {
      await applyDefaultPatch({ globalEnabled: els.globalEnabledToggle.checked });
    });

    els.resetSiteBtn.addEventListener('click', async () => {
      if (!activeHost) return;
      await Storage.clearSiteRule(activeHost);
      await syncUi(true);
    });

    els.reapplyBtn.addEventListener('click', async () => {
      await syncUi(true);
    });
  }

  async function init() {
    activeTab = await tabsQueryActive();
    activeHost = activeTab ? Storage.extractHostFromUrl(activeTab.url || '') : '';
    bindEvents();
    await syncUi(false);
  }

  init();
})();
