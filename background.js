/* global FeedFocusConfig */
if (typeof importScripts === "function") {
  importScripts("shared/sites-config.js");
}

const ACTIVE_ICONS = {
  16: "icons/icon-16.png",
  32: "icons/icon-32.png",
  48: "icons/icon-48.png",
  128: "icons/icon-128.png",
};

const PAUSED_ICONS = {
  16: "icons/icon-off-16.png",
  32: "icons/icon-off-32.png",
  48: "icons/icon-off-48.png",
  128: "icons/icon-off-128.png",
};

function getStoredSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get([FeedFocusConfig.STORAGE_KEY], (result) => {
      const merged = FeedFocusConfig.mergeWithDefaults(
        result && result[FeedFocusConfig.STORAGE_KEY]
      );
      resolve(merged);
    });
  });
}

function saveSettings(settings) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [FeedFocusConfig.STORAGE_KEY]: settings }, () => resolve(settings));
  });
}

async function ensureInitialized() {
  const existing = await new Promise((resolve) => {
    chrome.storage.local.get([FeedFocusConfig.STORAGE_KEY], (res) => {
      resolve(res ? res[FeedFocusConfig.STORAGE_KEY] : undefined);
    });
  });
  const merged = FeedFocusConfig.mergeWithDefaults(existing);
  if (!existing || JSON.stringify(existing) !== JSON.stringify(merged)) {
    await saveSettings(merged);
  }
  return merged;
}

function getSiteIdFromUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return FeedFocusConfig.detectSiteFromHostname(parsed.hostname);
  } catch {
    return null;
  }
}

async function updateActionForTab(tabId, url, settings) {
  if (typeof tabId !== "number" || tabId < 0) return;

  if (!settings.globalEnabled) {
    await chrome.action.setIcon({ tabId, path: PAUSED_ICONS }).catch(() => {});
    await chrome.action.setBadgeText({ tabId, text: "OFF" }).catch(() => {});
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#64748B" }).catch(() => {});
    return;
  }

  const siteId = getSiteIdFromUrl(url);
  const siteDisabled = Boolean(siteId && settings.sites[siteId]?.enabled === false);

  await chrome.action
    .setIcon({ tabId, path: siteDisabled ? PAUSED_ICONS : ACTIVE_ICONS })
    .catch(() => {});
  await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function syncActionState(settings) {
  const effective = settings || (await getStoredSettings());

  await chrome.action
    .setIcon({ path: effective.globalEnabled ? ACTIVE_ICONS : PAUSED_ICONS })
    .catch(() => {});
  await chrome.action
    .setBadgeText({ text: effective.globalEnabled ? "" : "OFF" })
    .catch(() => {});
  if (!effective.globalEnabled) {
    await chrome.action.setBadgeBackgroundColor({ color: "#64748B" }).catch(() => {});
  }

  const tabs = await chrome.tabs.query({}).catch(() => []);
  await Promise.all(
    tabs.map((tab) => updateActionForTab(tab.id, tab.url || tab.pendingUrl || "", effective))
  );
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await ensureInitialized();
  await syncActionState(settings);
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await ensureInitialized();
  await syncActionState(settings);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes[FeedFocusConfig.STORAGE_KEY]) return;
  const nextSettings = FeedFocusConfig.mergeWithDefaults(
    changes[FeedFocusConfig.STORAGE_KEY].newValue
  );
  syncActionState(nextSettings);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const [tab, settings] = await Promise.all([
    chrome.tabs.get(tabId).catch(() => null),
    getStoredSettings(),
  ]);
  if (tab) {
    await updateActionForTab(tabId, tab.url || tab.pendingUrl || "", settings);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "loading") return;
  const settings = await getStoredSettings();
  await updateActionForTab(tabId, changeInfo.url || tab?.url || "", settings);
});

ensureInitialized().then(syncActionState);
