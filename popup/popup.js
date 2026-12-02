/* global FeedFocusConfig */
(() => {
  "use strict";

  const Config = globalThis.FeedFocusConfig;
  if (!Config) return;

  const TAB_LABELS = {
    bilibili: "B站",
    youtube: "YouTube",
    zhihu: "知乎",
    xiaohongshu: "小红书",
    twitter: "X",
  };

  let settings = Config.cloneDefaultSettings();
  let currentSiteId = Config.SITE_ORDER[0];
  const expandedGroups = new Set();

  const elSettingsBtn = document.getElementById("settings-btn");
  const elSiteTabs = document.getElementById("site-tabs");
  const elPausedNotice = document.getElementById("paused-notice");
  const elPausedNoticeText = document.getElementById("paused-notice-text");
  const elPausedResumeBtn = document.getElementById("paused-resume-btn");
  const elChoicesMenuBtn = document.getElementById("choices-menu-btn");
  const elChoicesMenu = document.getElementById("choices-menu");
  const elBtnSelectAll = document.getElementById("btn-select-all");
  const elBtnSelectNone = document.getElementById("btn-select-none");
  const elBtnResetSite = document.getElementById("btn-reset-site");
  const elBtnTogglePeek = document.getElementById("btn-toggle-peek");
  const elBtnOpenBlocking = document.getElementById("btn-open-blocking");
  const elModuleList = document.getElementById("module-list");
  const elSiteFooter = document.getElementById("site-footer");

  async function loadSettings() {
    const { merged } = await Config.readSettingsFromStorage();
    return merged;
  }

  async function persistAndBroadcast(nextSettings) {
    settings = await Config.writeSettingsToStorage(nextSettings);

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

  function closeMenu() {
    elChoicesMenu.hidden = true;
    elChoicesMenuBtn.setAttribute("aria-expanded", "false");
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", settings.theme || "auto");
  }

  function renderTabs() {
    elSiteTabs.innerHTML = "";
    for (const siteId of Config.SITE_ORDER) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "site-tab";
      btn.dataset.site = siteId;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(siteId === currentSiteId));
      if (siteId === currentSiteId) {
        btn.classList.add("is-selected");
      }
      btn.textContent = TAB_LABELS[siteId] || Config.SITES[siteId].shortName;
      btn.addEventListener("click", () => {
        closeMenu();
        currentSiteId = siteId;
        render();
      });
      elSiteTabs.appendChild(btn);
    }
  }

  function createChoiceRow(mod, modulesState) {
    const label = document.createElement("label");
    label.className = "choice-row";
    label.setAttribute("role", "listitem");
    if (mod.desc) {
      label.title = mod.desc;
    }

    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.moduleKey = mod.key;
    input.checked = Boolean(modulesState[mod.key]);
    input.setAttribute("aria-label", mod.title);
    input.addEventListener("change", async () => {
      settings.sites[currentSiteId].modules[mod.key] = input.checked;
      await persistAndBroadcast(settings);
      render();
    });

    const text = document.createElement("span");
    text.className = "choice-label";
    text.textContent = mod.title;

    label.append(input, text);
    return label;
  }

  function renderSiteFooter(meta, modules) {
    const footerMods = meta.modules.filter((m) => m.group === "footer");
    elSiteFooter.innerHTML = "";
    if (footerMods.length === 0) {
      elSiteFooter.hidden = true;
      return;
    }

    elSiteFooter.hidden = false;
    for (const mod of footerMods) {
      const isOn = Boolean(modules[mod.key]);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `footer-mode-btn${isOn ? " is-on" : ""}`;
      btn.setAttribute("role", "switch");
      btn.setAttribute("aria-checked", String(isOn));
      btn.dataset.moduleKey = mod.key;
      if (mod.desc) btn.title = mod.desc;

      const label = document.createElement("span");
      label.textContent = mod.title;

      const sw = document.createElement("span");
      sw.className = "pill-switch";
      sw.setAttribute("aria-hidden", "true");
      const thumb = document.createElement("span");
      thumb.className = "pill-switch-thumb";
      sw.appendChild(thumb);

      btn.append(label, sw);
      btn.addEventListener("click", async () => {
        settings.sites[currentSiteId].modules[mod.key] = !isOn;
        await persistAndBroadcast(settings);
        render();
      });
      elSiteFooter.appendChild(btn);
    }
  }

  function renderSitePanel() {
    const meta = Config.SITES[currentSiteId];
    const siteCfg = settings.sites[currentSiteId];
    const modules = siteCfg?.modules || {};

    const globalPaused = !settings.globalEnabled;
    const sitePaused = siteCfg?.enabled === false;
    if (globalPaused) {
      elPausedNotice.hidden = false;
      elPausedNoticeText.textContent = "全局屏蔽已暂停";
    } else if (sitePaused) {
      elPausedNotice.hidden = false;
      elPausedNoticeText.textContent = `${meta.shortName} 已暂停屏蔽`;
    } else {
      elPausedNotice.hidden = true;
    }
    elModuleList.classList.toggle("is-dimmed", globalPaused || sitePaused);

    elModuleList.innerHTML = "";
    const groups =
      meta.groups && meta.groups.length > 0
        ? meta.groups
        : [{ key: "core", title: "", collapsible: false }];

    for (const group of groups) {
      const groupMods = meta.modules.filter((m) => (m.group || "core") === group.key);
      if (groupMods.length === 0) continue;

      const groupEl = document.createElement("div");
      groupEl.className = "module-group";
      groupEl.dataset.groupKey = group.key;

      const groupBody = document.createElement("div");
      groupBody.className = "group-body";

      if (group.collapsible) {
        const expandKey = `${currentSiteId}:${group.key}`;
        const isExpanded = expandedGroups.has(expandKey);
        groupEl.classList.add("is-collapsible");
        if (isExpanded) groupEl.classList.add("is-expanded");

        const enabledInGroup = groupMods.filter((m) => modules[m.key] === true).length;
        const headerBtn = document.createElement("button");
        headerBtn.type = "button";
        headerBtn.className = "group-header";
        headerBtn.dataset.groupToggle = group.key;
        headerBtn.setAttribute("aria-expanded", String(isExpanded));

        const titleSpan = document.createElement("span");
        titleSpan.textContent = group.title;

        const right = document.createElement("span");
        right.className = "group-header-right";
        const count = document.createElement("span");
        count.textContent = `${enabledInGroup}/${groupMods.length}`;
        const chevron = document.createElement("span");
        chevron.className = "group-chevron";
        chevron.textContent = "▶";
        right.append(count, chevron);

        headerBtn.append(titleSpan, right);
        headerBtn.addEventListener("click", () => {
          const willExpand = !expandedGroups.has(expandKey);
          if (willExpand) {
            expandedGroups.add(expandKey);
          } else {
            expandedGroups.delete(expandKey);
          }
          renderSitePanel();
          if (willExpand) {
            const expandedEl = elModuleList.querySelector(
              `.module-group[data-group-key="${group.key}"]`
            );
            if (expandedEl) {
              expandedEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
          }
        });
        groupEl.appendChild(headerBtn);
      }

      for (const mod of groupMods) {
        groupBody.appendChild(createChoiceRow(mod, modules));
      }

      groupEl.appendChild(groupBody);
      elModuleList.appendChild(groupEl);
    }

    renderSiteFooter(meta, modules);
  }

  function render() {
    applyTheme();
    renderTabs();
    renderSitePanel();
  }

  // Event bindings
  elSettingsBtn.addEventListener("click", async () => {
    const res = await chrome.runtime
      .sendMessage({ type: "FF_OPEN_SETTINGS", section: "general" })
      .catch(() => null);
    if (res?.ok) {
      window.close();
    } else if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    }
  });

  elPausedResumeBtn.addEventListener("click", async () => {
    if (!settings.globalEnabled) {
      settings.globalEnabled = true;
    } else {
      settings.sites[currentSiteId].enabled = true;
    }
    await persistAndBroadcast(settings);
    render();
  });

  elChoicesMenuBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const willOpen = elChoicesMenu.hidden;
    if (willOpen && elBtnTogglePeek) {
      try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          const st = await chrome.tabs
            .sendMessage(activeTab.id, { type: "FF_GET_PEEK_STATE" })
            .catch(() => null);
          if (st?.ok) {
            elBtnTogglePeek.textContent = st.peek ? "恢复遮罩隐藏" : "透视已屏蔽卡片";
          }
        }
      } catch {
        // Ignore
      }
    }
    elChoicesMenu.hidden = !willOpen;
    elChoicesMenuBtn.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", (e) => {
    if (
      !elChoicesMenu.hidden &&
      !elChoicesMenu.contains(e.target) &&
      !elChoicesMenuBtn.contains(e.target)
    ) {
      closeMenu();
    }
  });

  elBtnSelectAll.addEventListener("click", async () => {
    const meta = Config.SITES[currentSiteId];
    for (const mod of meta.modules) {
      if (mod.group === "footer") continue;
      settings.sites[currentSiteId].modules[mod.key] = true;
    }
    closeMenu();
    await persistAndBroadcast(settings);
    render();
  });

  elBtnSelectNone.addEventListener("click", async () => {
    const meta = Config.SITES[currentSiteId];
    for (const mod of meta.modules) {
      if (mod.group === "footer") continue;
      settings.sites[currentSiteId].modules[mod.key] = false;
    }
    closeMenu();
    await persistAndBroadcast(settings);
    render();
  });

  elBtnResetSite.addEventListener("click", async () => {
    settings.sites[currentSiteId] = Config.createDefaultSiteConfig(currentSiteId);
    closeMenu();
    await persistAndBroadcast(settings);
    render();
  });

  if (elBtnTogglePeek) {
    elBtnTogglePeek.addEventListener("click", async () => {
      closeMenu();
      try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          await chrome.tabs.sendMessage(activeTab.id, { type: "FF_TOGGLE_PEEK_BLOCKED" });
        }
      } catch {
        // Ignore
      }
    });
  }

  if (elBtnOpenBlocking) {
    elBtnOpenBlocking.addEventListener("click", async () => {
      closeMenu();
      const res = await chrome.runtime
        .sendMessage({ type: "FF_OPEN_SETTINGS", section: "blocking" })
        .catch(() => null);
      if (res?.ok) {
        window.close();
      }
    });
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if ((areaName !== "local" && areaName !== "sync") || !changes[Config.STORAGE_KEY]) return;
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
