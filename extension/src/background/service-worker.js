/**
 * Background service worker for Chrome & Safari MV3.
 * Syncs toolbar badge state with per-site adaptation settings.
 */
importScripts('../shared/storage.js');

const Storage = globalThis.ScreenFitStorage;
const api = Storage.getExtensionApi() || globalThis.browser || globalThis.chrome;

async function updateBadgeForTab(tabId, url) {
  if (!api || !api.action || !tabId) return;
  const host = Storage.extractHostFromUrl(url || '');
  if (!host) {
    try {
      if (api.action.setBadgeText) await api.action.setBadgeText({ tabId, text: '' });
    } catch {
      // Ignore on unsupported platforms
    }
    return;
  }

  const config = await Storage.loadConfig();
  const resolved = Storage.resolveSettingsForHost(config, host);
  const badgeText = resolved.enabled ? 'ON' : 'OFF';
  const badgeColor = resolved.enabled ? '#0284c7' : '#64748b';

  try {
    if (api.action.setBadgeText) {
      await api.action.setBadgeText({ tabId, text: badgeText });
    }
    if (api.action.setBadgeBackgroundColor) {
      await api.action.setBadgeBackgroundColor({ tabId, color: badgeColor });
    }
  } catch {
    // Ignore badge API differences across Safari iOS/macOS & Chrome
  }
}

async function refreshActiveTabBadge() {
  if (!api || !api.tabs || !api.tabs.query) return;
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    if (tabs && tabs[0]) {
      await updateBadgeForTab(tabs[0].id, tabs[0].url);
    }
  } catch {
    // Ignore
  }
}

if (api && api.tabs) {
  if (api.tabs.onActivated) {
    api.tabs.onActivated.addListener(async (activeInfo) => {
      try {
        const tab = await api.tabs.get(activeInfo.tabId);
        if (tab) await updateBadgeForTab(tab.id, tab.url);
      } catch {
        // Ignore
      }
    });
  }

  if (api.tabs.onUpdated) {
    api.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' || changeInfo.url) {
        updateBadgeForTab(tabId, changeInfo.url || (tab && tab.url));
      }
    });
  }
}

if (api && api.storage && api.storage.onChanged) {
  api.storage.onChanged.addListener(() => {
    refreshActiveTabBadge();
  });
}

if (api && api.commands && api.commands.onCommand) {
  api.commands.onCommand.addListener(async (command) => {
    if (command !== 'toggle-site-adapt' || !api.tabs || !api.tabs.query) return;
    try {
      const tabs = await api.tabs.query({ active: true, currentWindow: true });
      const tab = tabs && tabs[0];
      if (!tab || !tab.url) return;
      const host = Storage.extractHostFromUrl(tab.url);
      if (!host) return;

      const config = await Storage.loadConfig();
      const resolved = Storage.resolveSettingsForHost(config, host);
      const nextEnabled = !resolved.enabled;
      const patch = nextEnabled ? { enabled: true } : { enabled: false };
      if (nextEnabled && resolved.mode === 'off') {
        patch.mode = 'auto';
      }
      await Storage.updateSiteRule(host, patch);
      await updateBadgeForTab(tab.id, tab.url);

      if (api.tabs.sendMessage && tab.id) {
        try {
          await api.tabs.sendMessage(tab.id, { type: 'SCREENFIT_REAPPLY' });
        } catch {
          // Tab might not have content script injected yet
        }
      }
    } catch {
      // Ignore command errors
    }
  });
}

if (api && api.runtime && api.runtime.onInstalled) {
  api.runtime.onInstalled.addListener(async () => {
    const current = await Storage.loadConfig();
    await Storage.saveConfig(current);
    refreshActiveTabBadge();
  });
}
