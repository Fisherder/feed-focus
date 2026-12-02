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

const DNR_RULE_IDS = {
  XHS_ALLOW_BYPASS: 100,
  XHS_REDIRECT_CLEAN_SEARCH: 101,
  YT_REDIRECT_SUBSCRIPTIONS: 102,
};

async function syncDeclarativeRedirectRules(settings) {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) return;
  const effective = settings || (await getStoredSettings());
  const addRules = [];

  const xhsActive =
    Boolean(effective.globalEnabled) &&
    effective.sites?.xiaohongshu?.enabled !== false &&
    effective.sites?.xiaohongshu?.modules?.clean_search_home === true;

  if (xhsActive) {
    addRules.push(
      {
        id: DNR_RULE_IDS.XHS_ALLOW_BYPASS,
        priority: 2,
        action: { type: "allow" },
        condition: {
          urlFilter: "||xiaohongshu.com/explore*source=xhs_extension*",
          resourceTypes: ["main_frame"],
        },
      },
      {
        id: DNR_RULE_IDS.XHS_REDIRECT_CLEAN_SEARCH,
        priority: 1,
        action: {
          type: "redirect",
          redirect: { url: "https://www.xiaohongshu.com/browser_extension" },
        },
        condition: {
          regexFilter: "^https?://(www\\.)?xiaohongshu\\.com/(explore/?)?(\\?.*)?$",
          resourceTypes: ["main_frame"],
        },
      }
    );
  }

  const ytRedirectActive =
    Boolean(effective.globalEnabled) &&
    effective.sites?.youtube?.enabled !== false &&
    effective.sites?.youtube?.modules?.home_feed === true &&
    effective.sites?.youtube?.modules?.redirect_home === true;

  if (ytRedirectActive) {
    addRules.push({
      id: DNR_RULE_IDS.YT_REDIRECT_SUBSCRIPTIONS,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { url: "https://www.youtube.com/feed/subscriptions" },
      },
      condition: {
        regexFilter: "^https?://(www\\.)?youtube\\.com/?$",
        resourceTypes: ["main_frame"],
      },
    });
  }

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: Object.values(DNR_RULE_IDS),
      addRules,
    });
  } catch (err) {
    console.warn("[FeedFocus] Failed to update declarative redirect rules:", err);
  }
}

async function getStoredSettings() {
  const { merged } = await FeedFocusConfig.readSettingsFromStorage();
  return merged;
}

async function ensureInitialized() {
  const { raw, merged } = await FeedFocusConfig.readSettingsFromStorage();
  const strippedRaw = raw ? { ...raw } : null;
  if (strippedRaw) delete strippedRaw.updatedAt;
  if (!strippedRaw || JSON.stringify(strippedRaw) !== JSON.stringify(merged)) {
    await FeedFocusConfig.writeSettingsToStorage(merged);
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
  await Promise.all([syncActionState(settings), syncDeclarativeRedirectRules(settings)]);
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await ensureInitialized();
  await Promise.all([syncActionState(settings), syncDeclarativeRedirectRules(settings)]);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if ((areaName !== "local" && areaName !== "sync") || !changes[FeedFocusConfig.STORAGE_KEY]) return;
  const nextSettings = FeedFocusConfig.mergeWithDefaults(
    changes[FeedFocusConfig.STORAGE_KEY].newValue
  );
  syncActionState(nextSettings);
  syncDeclarativeRedirectRules(nextSettings);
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "FF_OPEN_SETTINGS") return false;
  (async () => {
    const baseUrl = chrome.runtime.getURL("settings/index.html");
    const section = typeof message.section === "string" && message.section ? `#${message.section}` : "#general";
    const targetUrl = `${baseUrl}${section}`;
    const tabs = await chrome.tabs.query({}).catch(() => []);
    const existing = tabs.find(
      (t) =>
        typeof t.url === "string" &&
        t.url.split("#")[0] === baseUrl &&
        Boolean(t.incognito) === Boolean(sender?.tab?.incognito)
    );
    if (existing && typeof existing.id === "number") {
      await chrome.tabs.update(existing.id, { active: true, url: targetUrl });
      if (typeof existing.windowId === "number") {
        await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
      }
    } else {
      await chrome.tabs.create({ url: targetUrl });
    }
    sendResponse({ ok: true });
  })().catch(() => sendResponse({ ok: false }));
  return true;
});

ensureInitialized().then((settings) =>
  Promise.all([syncActionState(settings), syncDeclarativeRedirectRules(settings)])
);
