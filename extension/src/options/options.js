(function () {
  const Storage = globalThis.ScreenFitStorage;

  const els = {
    toast: document.getElementById('save-toast'),
    bpEnabled: document.getElementById('bp-enabled'),
    bpNarrowMax: document.getElementById('bp-narrow-max'),
    bpWideMin: document.getElementById('bp-wide-min'),
    tiers: {
      narrow: {
        mode: document.getElementById('tier-narrow-mode'),
        minFontSize: document.getElementById('tier-narrow-font'),
        maxReadableWidth: document.getElementById('tier-narrow-width'),
      },
      standard: {
        mode: document.getElementById('tier-standard-mode'),
        minFontSize: document.getElementById('tier-standard-font'),
        maxReadableWidth: document.getElementById('tier-standard-width'),
      },
      wide: {
        mode: document.getElementById('tier-wide-mode'),
        minFontSize: document.getElementById('tier-wide-font'),
        maxReadableWidth: document.getElementById('tier-wide-width'),
      },
    },
    siteCount: document.getElementById('site-count'),
    siteRulesList: document.getElementById('site-rules-list'),
    syncEnabled: document.getElementById('sync-enabled'),
    exportBtn: document.getElementById('export-btn'),
    importInput: document.getElementById('import-input'),
    resetAllBtn: document.getElementById('reset-all-btn'),
  };

  let toastTimer = null;

  function showToast(text = '已自动保存') {
    els.toast.textContent = text;
    els.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 1800);
  }

  function describeRule(rule) {
    const parts = [];
    if (rule.enabled === false) parts.push('已暂停');
    if (rule.mode) parts.push(`模式: ${rule.mode}`);
    if (rule.customScale) parts.push(`缩放: ${Math.round(rule.customScale * 100)}%`);
    if (rule.minFontSize) parts.push(`最小字号: ${rule.minFontSize}px`);
    if (rule.maxReadableWidth) parts.push(`最大宽度: ${rule.maxReadableWidth}px`);
    return parts.join(' · ') || '自定义规则';
  }

  function render(config) {
    const bp = config.breakpoints;
    els.bpEnabled.checked = bp.enabled;
    els.bpNarrowMax.value = String(bp.narrowMaxWidth);
    els.bpWideMin.value = String(bp.wideMinWidth);
    els.syncEnabled.checked = config.syncEnabled;

    for (const tierName of ['narrow', 'standard', 'wide']) {
      const controls = els.tiers[tierName];
      const data = bp[tierName];
      controls.mode.value = data.mode;
      controls.minFontSize.value = String(data.minFontSize);
      controls.maxReadableWidth.value = String(data.maxReadableWidth);
    }

    const entries = Object.entries(config.siteRules || {});
    els.siteCount.textContent = `${entries.length} 个站点`;
    els.siteRulesList.innerHTML = '';

    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = '暂无站点独立规则。在任意网页点击扩展图标调整设置即可自动记录。';
      els.siteRulesList.appendChild(empty);
      return;
    }

    for (const [host, rule] of entries) {
      const row = document.createElement('div');
      row.className = 'rule-row';

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'rule-host';
      title.textContent = host;
      const meta = document.createElement('div');
      meta.className = 'rule-meta';
      meta.textContent = describeRule(rule);
      info.appendChild(title);
      info.appendChild(meta);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn secondary small';
      delBtn.textContent = '移除规则';
      delBtn.addEventListener('click', async () => {
        const next = await Storage.clearSiteRule(host);
        render(next);
        showToast(`已移除 ${host}`);
      });

      row.appendChild(info);
      row.appendChild(delBtn);
      els.siteRulesList.appendChild(row);
    }
  }

  async function saveBreakpointsFromForm() {
    const next = await Storage.updateBreakpoints({
      enabled: els.bpEnabled.checked,
      narrowMaxWidth: Number(els.bpNarrowMax.value),
      wideMinWidth: Number(els.bpWideMin.value),
      narrow: {
        mode: els.tiers.narrow.mode.value,
        minFontSize: Number(els.tiers.narrow.minFontSize.value),
        maxReadableWidth: Number(els.tiers.narrow.maxReadableWidth.value),
      },
      standard: {
        mode: els.tiers.standard.mode.value,
        minFontSize: Number(els.tiers.standard.minFontSize.value),
        maxReadableWidth: Number(els.tiers.standard.maxReadableWidth.value),
      },
      wide: {
        mode: els.tiers.wide.mode.value,
        minFontSize: Number(els.tiers.wide.minFontSize.value),
        maxReadableWidth: Number(els.tiers.wide.maxReadableWidth.value),
      },
    });
    render(next);
    showToast();
  }

  function bindEvents() {
    els.bpEnabled.addEventListener('change', saveBreakpointsFromForm);
    els.bpNarrowMax.addEventListener('change', saveBreakpointsFromForm);
    els.bpWideMin.addEventListener('change', saveBreakpointsFromForm);

    for (const tierName of ['narrow', 'standard', 'wide']) {
      const c = els.tiers[tierName];
      c.mode.addEventListener('change', saveBreakpointsFromForm);
      c.minFontSize.addEventListener('change', saveBreakpointsFromForm);
      c.maxReadableWidth.addEventListener('change', saveBreakpointsFromForm);
    }

    els.syncEnabled.addEventListener('change', async () => {
      const cfg = await Storage.loadConfig();
      const next = await Storage.saveConfig({ ...cfg, syncEnabled: els.syncEnabled.checked });
      render(next);
      showToast();
    });

    els.exportBtn.addEventListener('click', async () => {
      const json = await Storage.exportConfigJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'screenfit-config.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    els.importInput.addEventListener('change', async () => {
      const file = els.importInput.files && els.importInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const next = await Storage.importConfigJson(text);
        render(next);
        showToast('配置已导入');
      } catch {
        showToast('导入失败：JSON 格式无效');
      } finally {
        els.importInput.value = '';
      }
    });

    els.resetAllBtn.addEventListener('click', async () => {
      const next = await Storage.saveConfig({});
      render(next);
      showToast('已恢复默认配置');
    });
  }

  async function init() {
    bindEvents();
    const cfg = await Storage.loadConfig();
    render(cfg);
  }

  init();
})();
