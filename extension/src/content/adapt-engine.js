/**
 * ScreenFit Content Adaptation Engine
 * Dynamically adapts any webpage to the current screen / window size.
 */
(function () {
  if (window.__screenFitLoaded) return;
  window.__screenFitLoaded = true;

  const Storage = globalThis.ScreenFitStorage;
  const LayoutMath = globalThis.ScreenFitMath;
  if (!Storage || !LayoutMath) return;

  const ROOT_CLASSES = [
    'sf-active',
    'sf-reflow',
    'sf-media-fit',
    'sf-readable-width',
    'sf-min-font',
    'sf-scale',
    'sf-scale-transform',
  ];

  const MANAGED_ATTRS = [
    'data-sf-clamp',
    'data-sf-flex-wrap',
    'data-sf-scroll',
    'data-sf-code',
    'data-sf-wordwrap',
    'data-sf-media',
    'data-sf-media-autoheight',
    'data-sf-readable-target',
    'data-sf-minfont',
  ];

  const BLOCK_TAGS = new Set([
    'DIV',
    'SECTION',
    'MAIN',
    'ARTICLE',
    'HEADER',
    'FOOTER',
    'ASIDE',
    'NAV',
    'FORM',
    'UL',
    'OL',
    'LI',
    'FIGURE',
    'FIELDSET',
    'BLOCKQUOTE',
    'P',
  ]);

  const MEDIA_TAGS = new Set(['IMG', 'VIDEO', 'IFRAME', 'CANVAS', 'SVG', 'EMBED', 'OBJECT']);
  const TEXT_TAGS = new Set(['P', 'LI', 'TD', 'TH', 'DD', 'DT', 'BLOCKQUOTE', 'SPAN', 'DIV']);

  const state = {
    rawConfig: null,
    settings: null,
    lastViewportWidth: 0,
    lastStatus: {
      host: Storage.normalizeHost(window.location.hostname),
      enabled: true,
      effectiveMode: 'auto',
      appliedStrategy: 'none',
      activeTier: null,
      scaleRatio: 1,
      viewportWidth: 0,
      initialContentWidth: 0,
      finalContentWidth: 0,
      fixedElementsCount: 0,
      overflowFixedPx: 0,
    },
    isApplying: false,
    debounceTimer: null,
    mutationTimer: null,
    mutationObserver: null,
    resizeObserver: null,
  };

  function getViewportWidth() {
    // window.innerWidth remains stable in CSS pixels even if zoom is applied in some engines,
    // and we measure cleanly when zoom is cleared.
    const docEl = document.documentElement;
    return Math.max(1, Math.round(window.innerWidth || (docEl ? docEl.clientWidth : 0) || 1));
  }

  function measureContentWidth() {
    const docEl = document.documentElement;
    const body = document.body;
    const docScroll = docEl ? docEl.scrollWidth : 0;
    const bodyScroll = body ? body.scrollWidth : 0;
    return Math.max(docScroll, bodyScroll, getViewportWidth());
  }

  function clearScaleStyles() {
    const docEl = document.documentElement;
    if (!docEl) return;
    docEl.classList.remove('sf-scale', 'sf-scale-transform');
    docEl.style.removeProperty('zoom');
    docEl.style.removeProperty('--sf-scale');
    docEl.style.removeProperty('--sf-inv-width');
  }

  function clearReflowAttributes() {
    const docEl = document.documentElement;
    if (!docEl) return;
    for (const cls of ROOT_CLASSES) {
      docEl.classList.remove(cls);
    }
    docEl.style.removeProperty('--sf-max-width');
    docEl.style.removeProperty('--sf-min-font');

    const selector = MANAGED_ATTRS.map((attr) => `[${attr}]`).join(',');
    const marked = document.querySelectorAll(selector);
    for (const el of marked) {
      for (const attr of MANAGED_ATTRS) {
        if (el.hasAttribute(attr)) el.removeAttribute(attr);
      }
    }
  }

  function restoreViewportMeta() {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    if (meta.hasAttribute('data-sf-created')) {
      meta.remove();
      return;
    }
    if (meta.hasAttribute('data-sf-orig-viewport')) {
      meta.setAttribute('content', meta.getAttribute('data-sf-orig-viewport') || '');
      meta.removeAttribute('data-sf-orig-viewport');
    }
  }

  function ensureResponsiveViewportMeta() {
    const head = document.head || document.documentElement;
    if (!head) return;
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1.0';
      meta.setAttribute('data-sf-created', '1');
      head.appendChild(meta);
      return;
    }
    const content = meta.getAttribute('content') || '';
    // Fix desktop-locked viewport metas like "width=1024" or "width=1200"
    if (/width\s*=\s*\d+/i.test(content) && !/width\s*=\s*device-width/i.test(content)) {
      if (!meta.hasAttribute('data-sf-orig-viewport')) {
        meta.setAttribute('data-sf-orig-viewport', content);
      }
      const updated = content.replace(/width\s*=\s*\d+/i, 'width=device-width');
      meta.setAttribute('content', updated);
    }
  }

  function cleanupAll() {
    clearScaleStyles();
    clearReflowAttributes();
    restoreViewportMeta();
  }

  function applyReadableWidth(maxReadableWidth) {
    const docEl = document.documentElement;
    if (!docEl || !maxReadableWidth || maxReadableWidth <= 0) return;
    const viewportWidth = getViewportWidth();
    if (viewportWidth <= maxReadableWidth) return;

    docEl.classList.add('sf-readable-width');
    docEl.style.setProperty('--sf-max-width', `${maxReadableWidth}px`);

    const targets = document.querySelectorAll('main, article, [role="main"]');
    if (targets.length > 0) {
      for (const target of targets) {
        const rect = target.getBoundingClientRect();
        if (rect.width > maxReadableWidth) {
          target.setAttribute('data-sf-readable-target', '1');
        }
      }
    } else if (document.body) {
      document.body.setAttribute('data-sf-readable-target', '1');
    }
  }

  function applyMinFontSize(minFontSize) {
    const docEl = document.documentElement;
    if (!docEl || !minFontSize || minFontSize <= 0 || !document.body) return;
    docEl.classList.add('sf-min-font');
    docEl.style.setProperty('--sf-min-font', `${minFontSize}px`);

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    let count = 0;
    const MAX_NODES = 1500;

    while (node && count < MAX_NODES) {
      count += 1;
      if (TEXT_TAGS.has(node.tagName) && node.childNodes.length > 0) {
        // Only inspect elements that directly hold meaningful text
        let hasDirectText = false;
        for (const child of node.childNodes) {
          if (child.nodeType === Node.TEXT_NODE && child.nodeValue && child.nodeValue.trim().length > 2) {
            hasDirectText = true;
            break;
          }
        }
        if (hasDirectText) {
          const cs = window.getComputedStyle(node);
          const fontSize = parseFloat(cs.fontSize);
          if (Number.isFinite(fontSize) && fontSize > 0 && fontSize < minFontSize) {
            node.setAttribute('data-sf-minfont', '1');
          }
        }
      }
      node = walker.nextNode();
    }
  }

  function reflowOverflowingElements(viewportWidth, fitMediaAndTables) {
    const body = document.body;
    if (!body) return 0;

    const docEl = document.documentElement;
    docEl.classList.add('sf-active', 'sf-reflow');
    if (fitMediaAndTables) {
      docEl.classList.add('sf-media-fit');
    }

    let fixedCount = 0;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT);
    let el = walker.nextNode();
    let visited = 0;
    const MAX_ELEMENTS = 3500;

    while (el && visited < MAX_ELEMENTS) {
      visited += 1;
      const tag = el.tagName;

      // Skip invisible or zero-size elements quickly
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'LINK') {
        el = walker.nextNode();
        continue;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        el = walker.nextNode();
        continue;
      }

      const overflowsRight = rect.right > viewportWidth + 2 || rect.width > viewportWidth + 2;
      const scrollsInternally = el.scrollWidth > viewportWidth + 2;

      if (fitMediaAndTables && tag === 'TABLE' && (overflowsRight || scrollsInternally)) {
        el.setAttribute('data-sf-scroll', 'x');
        fixedCount += 1;
      } else if (fitMediaAndTables && (tag === 'PRE' || tag === 'CODE') && (overflowsRight || scrollsInternally)) {
        el.setAttribute('data-sf-code', 'wrap');
        fixedCount += 1;
      } else if (fitMediaAndTables && MEDIA_TAGS.has(tag) && (overflowsRight || rect.width > viewportWidth)) {
        el.setAttribute('data-sf-media', '1');
        if (tag === 'IMG' || tag === 'VIDEO') {
          const cs = window.getComputedStyle(el);
          if (cs.objectFit !== 'cover' && cs.position !== 'absolute') {
            el.setAttribute('data-sf-media-autoheight', '1');
          }
        }
        fixedCount += 1;
      } else if (overflowsRight || scrollsInternally) {
        const cs = window.getComputedStyle(el);
        if (cs.display === 'flex' || cs.display === 'inline-flex') {
          if (cs.flexWrap === 'nowrap') {
            el.setAttribute('data-sf-flex-wrap', '1');
            fixedCount += 1;
          }
        }
        if (BLOCK_TAGS.has(tag) || cs.display === 'block' || cs.display === 'grid') {
          el.setAttribute('data-sf-clamp', 'block');
          fixedCount += 1;
        }
        if (el.scrollWidth > el.clientWidth + 4 && el.clientWidth > 0) {
          el.setAttribute('data-sf-wordwrap', '1');
        }
      }

      el = walker.nextNode();
    }

    return fixedCount;
  }

  function applyScaleStrategy(scaleRatio) {
    const docEl = document.documentElement;
    if (!docEl) return;

    docEl.classList.add('sf-active', 'sf-scale');

    const supportsZoom =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('zoom', '0.8');

    if (supportsZoom) {
      docEl.style.zoom = String(scaleRatio);
    } else {
      docEl.classList.add('sf-scale-transform');
      docEl.style.setProperty('--sf-scale', String(scaleRatio));
      docEl.style.setProperty('--sf-inv-width', `${(100 / scaleRatio).toFixed(3)}%`);
    }
  }

  function runAdaptation(reason = 'auto') {
    if (state.isApplying || !document.documentElement) return;
    if (!state.rawConfig) return;

    state.isApplying = true;
    disconnectMutationObserver();

    try {
      const preMeasureVw = getViewportWidth();
      const settings = Storage.resolveSettingsForHost(
        state.rawConfig,
        window.location.hostname,
        preMeasureVw
      );
      state.settings = settings;
      const host = Storage.normalizeHost(window.location.hostname);

      if (!settings.enabled || settings.effectiveMode === 'off') {
        cleanupAll();
        const vw = getViewportWidth();
        const cw = measureContentWidth();
        state.lastViewportWidth = vw;
        state.lastStatus = {
          host,
          enabled: false,
          effectiveMode: 'off',
          appliedStrategy: 'none',
          activeTier: settings.activeTier,
          scaleRatio: 1,
          viewportWidth: vw,
          initialContentWidth: cw,
          finalContentWidth: cw,
          fixedElementsCount: 0,
          overflowFixedPx: 0,
        };
        return;
      }

      // Reset cleanly before measuring natural page dimensions
      cleanupAll();
      ensureResponsiveViewportMeta();

      const viewportWidth = getViewportWidth();
      const initialContentWidth = measureContentWidth();
      let fixedElementsCount = 0;
      let postReflowWidth = initialContentWidth;

      if (settings.effectiveMode === 'auto' || settings.effectiveMode === 'reflow') {
        fixedElementsCount = reflowOverflowingElements(viewportWidth, settings.fitMediaAndTables);
        postReflowWidth = measureContentWidth();
      }

      const decision = LayoutMath.chooseStrategy({
        effectiveMode: settings.effectiveMode,
        viewportWidth,
        initialContentWidth,
        postReflowContentWidth: postReflowWidth,
        customScale: settings.customScale,
        maxReadableWidth: settings.maxReadableWidth,
        minFontSize: settings.minFontSize,
      });

      if (decision.strategy === 'none') {
        clearScaleStyles();
        clearReflowAttributes();
      } else if (decision.strategy === 'scale') {
        clearReflowAttributes();
        applyScaleStrategy(decision.scaleRatio);
      } else {
        // Keep reflow active and apply optional readability enhancements
        applyReadableWidth(settings.maxReadableWidth);
        applyMinFontSize(settings.minFontSize);
      }

      const finalContentWidth =
        decision.strategy === 'scale'
          ? Math.round(initialContentWidth * decision.scaleRatio)
          : measureContentWidth();

      state.lastViewportWidth = viewportWidth;
      state.lastStatus = {
        host,
        enabled: true,
        effectiveMode: settings.effectiveMode,
        appliedStrategy: decision.strategy,
        activeTier: settings.activeTier,
        scaleRatio: decision.scaleRatio,
        viewportWidth,
        initialContentWidth,
        finalContentWidth,
        fixedElementsCount,
        overflowFixedPx: Math.max(0, initialContentWidth - finalContentWidth),
        reason,
      };
    } finally {
      state.isApplying = false;
      connectMutationObserver();
    }
  }

  function scheduleAdaptation(delayMs = 120, reason = 'resize') {
    if (state.debounceTimer) {
      clearTimeout(state.debounceTimer);
    }
    state.debounceTimer = setTimeout(() => {
      state.debounceTimer = null;
      runAdaptation(reason);
    }, delayMs);
  }

  function connectMutationObserver() {
    if (!document.body || state.mutationObserver) return;
    state.mutationObserver = new MutationObserver((mutations) => {
      if (state.isApplying || !state.settings || !state.settings.enabled) return;

      let hasRelevantChange = false;
      for (const m of mutations) {
        if (m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
          hasRelevantChange = true;
          break;
        }
        if (
          m.type === 'attributes' &&
          m.attributeName &&
          !m.attributeName.startsWith('data-sf-') &&
          m.target !== document.documentElement
        ) {
          hasRelevantChange = true;
          break;
        }
      }

      if (!hasRelevantChange) return;
      if (state.mutationTimer) clearTimeout(state.mutationTimer);
      state.mutationTimer = setTimeout(() => {
        state.mutationTimer = null;
        if (!state.settings || !state.settings.enabled) return;
        const vw = getViewportWidth();
        const currentOverflow = measureContentWidth() > vw + 2;
        if (currentOverflow || state.lastStatus.appliedStrategy === 'reflow') {
          if (state.lastStatus.appliedStrategy === 'reflow') {
            state.isApplying = true;
            disconnectMutationObserver();
            try {
              const extraFixed = reflowOverflowingElements(vw, state.settings.fitMediaAndTables);
              applyMinFontSize(state.settings.minFontSize);
              state.lastStatus.fixedElementsCount += extraFixed;
            } finally {
              state.isApplying = false;
              connectMutationObserver();
            }
          } else {
            runAdaptation('dom-mutation');
          }
        }
      }, 350);
    });

    state.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false,
    });
  }

  function disconnectMutationObserver() {
    if (state.mutationObserver) {
      state.mutationObserver.disconnect();
      state.mutationObserver = null;
    }
  }

  function setupObservers() {
    window.addEventListener(
      'resize',
      () => {
        const vw = getViewportWidth();
        if (Math.abs(vw - state.lastViewportWidth) >= 4) {
          scheduleAdaptation(120, 'window-resize');
        }
      },
      { passive: true }
    );

    if (typeof ResizeObserver === 'function' && document.documentElement) {
      state.resizeObserver = new ResizeObserver(() => {
        const vw = getViewportWidth();
        if (Math.abs(vw - state.lastViewportWidth) >= 4) {
          scheduleAdaptation(120, 'resize-observer');
        }
      });
      state.resizeObserver.observe(document.documentElement);
    }

    connectMutationObserver();
  }

  async function refreshSettingsAndApply(reason = 'init') {
    state.rawConfig = await Storage.loadConfig();
    state.settings = Storage.resolveSettingsForHost(
      state.rawConfig,
      window.location.hostname,
      getViewportWidth()
    );
    runAdaptation(reason);
  }

  function registerMessageHandlers() {
    const api = Storage.getExtensionApi();
    if (!api) return;

    if (api.runtime && api.runtime.onMessage) {
      api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || typeof message !== 'object') return false;
        if (message.type === 'SCREENFIT_GET_STATUS') {
          sendResponse({
            status: state.lastStatus,
            settings: state.settings,
          });
          return false;
        }
        if (message.type === 'SCREENFIT_REAPPLY') {
          refreshSettingsAndApply('popup-update').then(() => {
            sendResponse({
              status: state.lastStatus,
              settings: state.settings,
            });
          });
          return true;
        }
        return false;
      });
    }

    if (api.storage && api.storage.onChanged) {
      api.storage.onChanged.addListener((changes, areaName) => {
        if ((areaName !== 'local' && areaName !== 'sync') || !changes[Storage.STORAGE_KEY]) return;
        state.rawConfig = Storage.sanitizeConfig(changes[Storage.STORAGE_KEY].newValue);
        state.settings = Storage.resolveSettingsForHost(
          state.rawConfig,
          window.location.hostname,
          getViewportWidth()
        );
        runAdaptation('storage-change');
      });
    }
  }

  async function init() {
    registerMessageHandlers();
    state.rawConfig = await Storage.loadConfig();
    state.settings = Storage.resolveSettingsForHost(
      state.rawConfig,
      window.location.hostname,
      getViewportWidth()
    );

    if (document.readyState === 'loading') {
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          setupObservers();
          runAdaptation('dom-ready');
        },
        { once: true }
      );
    } else {
      setupObservers();
      runAdaptation('ready');
    }

    window.addEventListener(
      'load',
      () => {
        scheduleAdaptation(80, 'window-load');
      },
      { once: true }
    );
  }

  init();
})();
