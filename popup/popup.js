/* global FeedFocusConfig */
(() => {
  "use strict";

  const Config = globalThis.FeedFocusConfig;
  if (!Config) return;

  const THEME_SEQUENCE = ["auto", "light", "dark"];
  const THEME_LABELS = {
    auto: "自动",
    light: "浅色",
    dark: "深色",
  };

  let settings = Config.cloneDefaultSettings();
  let currentSiteId = Config.SITE_ORDER[0];

  const elGlobalToggle = document.getElementById("global-toggle");
  const elStatusBadge = document.getElementById("status-badge");
  const elThemeBtn = document.getElementById("theme-btn");
  const elThemeLabel = document.getElementById("theme-label");
  const elSiteTabs = document.getElementById("site-tabs");
  const elSiteAccentDot = document.getElementById("site-accent-dot");
  const elSiteName = document.getElementById("site-name");
  const elSiteDomains = document.getElementById("site-domains");
  const elSiteSummary = document.getElementById("site-summary");
  const elSiteToggle = document.getElementById("site-toggle");
  const elSitePausedNote = document.getElementById("site-paused-note");
  const elModuleList = document.getElementById("module-list");
  const elPausedOverlay = document.getElementById("paused-overlay");
  const elResumeGlobalBtn = document.getElementById("resume-global-btn");
  const elBtnSelectAll = document.getElementById("btn-select-all");
  const elBtnSelectNone = document.getElementById("btn-select-none");
  const elBtnResetSite = document.getElementById("btn-reset-site");
  const elPrefShowHint = document.getElementById("pref-show-hint");
  const elPrefSlashSearch = document.getElementById("pref-slash-search");

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get([Config.STORAGE_KEY], (res) => {
        resolve(Config.mergeWithDefaults(res && res[Config.STORAGE_KEY]));
      });
    });
  }

  async function persistAndBroadcast(nextSettings) {
    settings = Config.mergeWithDefaults(nextSettings);
    await new Promise((resolve) => {
      chrome.storage.local.set({ [Config.STORAGE_KEY]: settings }, resolve);
    });

    const tabs = await chrome.tabs.query({}).catch(() => []);
    await Promise.all(
      tabs
        .filter((t) => {
          if (!t.id || !t.url) return false;
          try {
            return Boolean(Config.detectSiteFromHostname(new URL(t.url).hostname));
          } catch {
            return false;
          }
        })
        .map((t) =>
          chrome.tabs
            .sendMessage(t.id, { type: "FF_SETTINGS_UPDATED", settings })
            .catch(() => {})
        )
    );
  }

  async function detectActiveTabSite() {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const url = activeTab?.url || activeTab?.pendingUrl;
      if (!url) return null;
      return Config.detectSiteFromHostname(new URL(url).hostname);
    } catch {
      return null;
    }
  }

  function applyTheme() {
    const theme = settings.theme || "auto";
    document.documentElement.setAttribute("data-theme", theme);
    elThemeLabel.textContent = THEME_LABELS[theme] || "自动";
  }

  function renderTabs() {
    elSiteTabs.innerHTML = "";
    for (const siteId of Config.SITE_ORDER) {
      const meta = Config.SITES[siteId];
      const siteCfg = settings.sites[siteId];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "site-tab";
      btn.dataset.site = siteId;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(siteId === currentSiteId));
      if (siteId === currentSiteId) {
        btn.classList.add("is-selected");
      }

      const dot = document.createElement("span");
      dot.className = "site-tab-dot";
      dot.style.setProperty("--site-color", meta.accentColor);
      if (settings.globalEnabled && siteCfg?.enabled) {
        dot.classList.add("is-on");
      }

      const label = document.createElement("span");
      label.textContent = meta.shortName;

      btn.append(dot, label);
      btn.addEventListener("click", () => {
        currentSiteId = siteId;
        render();
      });
      elSiteTabs.appendChild(btn);
    }
  }

  function renderSitePanel() {
    const meta = Config.SITES[currentSiteId];
    const siteCfg = settings.sites[currentSiteId];
    const modules = siteCfg?.modules || {};
    const totalCount = meta.modules.length;
    const enabledCount = meta.modules.filter((m) => modules[m.key] === true).length;

    elSiteAccentDot.style.background = meta.accentColor;
    elSiteName.textContent = meta.name;
    elSiteDomains.textContent = meta.domainsLabel;
    elSiteSummary.textContent = `已开启 ${enabledCount} / ${totalCount} 个屏蔽模块`;
    elSiteToggle.checked = Boolean(siteCfg?.enabled);
    elSitePausedNote.hidden = Boolean(siteCfg?.enabled);
    elModuleList.classList.toggle("is-site-disabled", !siteCfg?.enabled);

    elModuleList.innerHTML = "";
    for (const mod of meta.modules) {
      const label = document.createElement("label");
      label.className = "module-item";
      label.setAttribute("role", "listitem");

      const info = document.createElement("div");
      info.className = "module-info";

      const title = document.createElement("div");
      title.className = "module-title";
      title.textContent = mod.title;

      const desc = document.createElement("div");
      desc.className = "module-desc";
      desc.textContent = mod.desc;

      info.append(title, desc);

      const switchWrap = document.createElement("span");
      switchWrap.className = "switch";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.dataset.moduleKey = mod.key;
      input.checked = Boolean(modules[mod.key]);
      input.setAttribute("aria-label", mod.title);
      input.addEventListener("change", async () => {
        settings.sites[currentSiteId].modules[mod.key] = input.checked;
        await persistAndBroadcast(settings);
        render();
      });

      const slider = document.createElement("span");
      slider.className = "slider";
      switchWrap.append(input, slider);

      label.append(info, switchWrap);
      elModuleList.appendChild(label);
    }
  }

  function render() {
    applyTheme();

    const active = Boolean(settings.globalEnabled);
    elGlobalToggle.checked = active;
    elStatusBadge.textContent = active ? "保护中" : "已暂停";
    elStatusBadge.classList.toggle("is-paused", !active);
    elPausedOverlay.hidden = active;

    elPrefShowHint.checked = Boolean(settings.showCleanHint);
    elPrefSlashSearch.checked = Boolean(settings.slashSearchShortcut);

    renderTabs();
    renderSitePanel();
  }

  // Event bindings
  elGlobalToggle.addEventListener("change", async () => {
    settings.globalEnabled = elGlobalToggle.checked;
    await persistAndBroadcast(settings);
    render();
  });

  elResumeGlobalBtn.addEventListener("click", async () => {
    settings.globalEnabled = true;
    await persistAndBroadcast(settings);
    render();
  });

  elThemeBtn.addEventListener("click", async () => {
    const idx = THEME_SEQUENCE.indexOf(settings.theme || "auto");
    settings.theme = THEME_SEQUENCE[(idx + 1) % THEME_SEQUENCE.length];
    await persistAndBroadcast(settings);
    render();
  });

  elSiteToggle.addEventListener("change", async () => {
    settings.sites[currentSiteId].enabled = elSiteToggle.checked;
    await persistAndBroadcast(settings);
    render();
  });

  elBtnSelectAll.addEventListener("click", async () => {
    const meta = Config.SITES[currentSiteId];
    for (const mod of meta.modules) {
      settings.sites[currentSiteId].modules[mod.key] = true;
    }
    await persistAndBroadcast(settings);
    render();
  });

  elBtnSelectNone.addEventListener("click", async () => {
    const meta = Config.SITES[currentSiteId];
    for (const mod of meta.modules) {
      settings.sites[currentSiteId].modules[mod.key] = false;
    }
    await persistAndBroadcast(settings);
    render();
  });

  elBtnResetSite.addEventListener("click", async () => {
    settings.sites[currentSiteId] = Config.createDefaultSiteConfig(currentSiteId);
    await persistAndBroadcast(settings);
    render();
  });

  elPrefShowHint.addEventListener("change", async () => {
    settings.showCleanHint = elPrefShowHint.checked;
    await persistAndBroadcast(settings);
  });

  elPrefSlashSearch.addEventListener("change", async () => {
    settings.slashSearchShortcut = elPrefSlashSearch.checked;
    await persistAndBroadcast(settings);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[Config.STORAGE_KEY]) return;
    settings = Config.mergeWithDefaults(changes[Config.STORAGE_KEY].newValue);
    render();
  });

  document.addEventListener("DOMContentLoaded", async () => {
    const [loaded, detectedSite] = await Promise.all([
      loadSettings(),
      detectActiveTabSite(),
    ]);
    settings = loaded;
    if (detectedSite && Config.SITES[detectedSite]) {
      currentSiteId = detectedSite;
    }
    render();
  });
})();
