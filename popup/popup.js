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
  let activeView = "sites"; // "sites" | "keywords"
  const expandedGroups = new Set();

  const elGlobalToggle = document.getElementById("global-toggle");
  const elStatusBadge = document.getElementById("status-badge");
  const elKeywordBtn = document.getElementById("keyword-btn");
  const elKeywordCountPill = document.getElementById("keyword-count-pill");
  const elThemeBtn = document.getElementById("theme-btn");
  const elThemeLabel = document.getElementById("theme-label");
  const elSitesView = document.getElementById("sites-view");
  const elKeywordView = document.getElementById("keyword-view");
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
  const elPrefCleanSearch = document.getElementById("pref-clean-search");
  const elPrefShowHint = document.getElementById("pref-show-hint");
  const elPrefSlashSearch = document.getElementById("pref-slash-search");

  const elKeywordEnabledToggle = document.getElementById("keyword-enabled-toggle");
  const elKeywordTextarea = document.getElementById("keyword-textarea");
  const elKeywordStatus = document.getElementById("keyword-status");
  const elBtnKeywordBack = document.getElementById("btn-keyword-back");
  const elBtnKeywordClear = document.getElementById("btn-keyword-clear");
  const elBtnKeywordSave = document.getElementById("btn-keyword-save");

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

  function applyTheme() {
    const theme = settings.theme || "auto";
    document.documentElement.setAttribute("data-theme", theme);
    elThemeLabel.textContent = THEME_LABELS[theme] || "自动";
  }

  function createModuleRow(mod, modulesState) {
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
    input.checked = Boolean(modulesState[mod.key]);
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
    return label;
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
    const groups = meta.groups && meta.groups.length > 0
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

        const left = document.createElement("span");
        left.className = "group-header-left";
        const chevron = document.createElement("span");
        chevron.className = "group-chevron";
        chevron.textContent = "▶";
        const titleSpan = document.createElement("span");
        titleSpan.textContent = group.title;
        left.append(chevron, titleSpan);

        const countSpan = document.createElement("span");
        countSpan.className = "group-count";
        countSpan.textContent = `已隐藏 ${enabledInGroup} / ${groupMods.length}`;

        headerBtn.append(left, countSpan);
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

        const quickBar = document.createElement("div");
        quickBar.className = "group-quick-bar";

        const btnGroupAll = document.createElement("button");
        btnGroupAll.type = "button";
        btnGroupAll.className = "mini-link-btn";
        btnGroupAll.textContent = "本组全隐";
        btnGroupAll.addEventListener("click", async () => {
          for (const mod of groupMods) {
            settings.sites[currentSiteId].modules[mod.key] = true;
          }
          await persistAndBroadcast(settings);
          render();
        });

        const btnGroupNone = document.createElement("button");
        btnGroupNone.type = "button";
        btnGroupNone.className = "mini-link-btn";
        btnGroupNone.textContent = "本组全显";
        btnGroupNone.addEventListener("click", async () => {
          for (const mod of groupMods) {
            settings.sites[currentSiteId].modules[mod.key] = false;
          }
          await persistAndBroadcast(settings);
          render();
        });

        quickBar.append(btnGroupAll, btnGroupNone);
        groupBody.appendChild(quickBar);
      }

      for (const mod of groupMods) {
        groupBody.appendChild(createModuleRow(mod, modules));
      }

      groupEl.appendChild(groupBody);
      elModuleList.appendChild(groupEl);
    }
  }

  function validateKeywordText(rawText) {
    const lines = rawText.split(/\r?\n/);
    const validRules = [];
    const errors = [];
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const parsed = Config.parseKeywordRuleLine(trimmed);
      if (parsed && parsed.valid) {
        validRules.push(parsed.raw);
      } else if (parsed) {
        errors.push(`第 ${idx + 1} 行正则无效：${parsed.error}`);
      }
    });
    return { validRules, errors };
  }

  function updateKeywordStatusFromTextarea() {
    const { validRules, errors } = validateKeywordText(elKeywordTextarea.value);
    if (errors.length > 0) {
      elKeywordStatus.textContent = errors[0];
      elKeywordStatus.classList.add("is-error");
      return { validRules, errors };
    }
    elKeywordStatus.textContent = `当前共 ${validRules.length} 条有效规则`;
    elKeywordStatus.classList.remove("is-error");
    return { validRules, errors };
  }

  function renderKeywordPanel() {
    const activeCount = settings.keywordBlockEnabled ? settings.keywordRules.length : 0;
    elKeywordCountPill.textContent = String(activeCount);
    elKeywordCountPill.hidden = activeCount === 0;
    elKeywordBtn.classList.toggle("is-active", activeView === "keywords");

    elSitesView.hidden = activeView !== "sites";
    elKeywordView.hidden = activeView !== "keywords";
    elKeywordEnabledToggle.checked = Boolean(settings.keywordBlockEnabled);
    if (activeView === "keywords" && document.activeElement !== elKeywordTextarea) {
      elKeywordTextarea.value = settings.keywordRules.join("\n");
      updateKeywordStatusFromTextarea();
    }
  }

  function render() {
    applyTheme();

    const active = Boolean(settings.globalEnabled);
    elGlobalToggle.checked = active;
    elStatusBadge.textContent = active ? "保护中" : "已暂停";
    elStatusBadge.classList.toggle("is-paused", !active);
    elPausedOverlay.hidden = active;

    elPrefCleanSearch.checked = Boolean(settings.cleanSearchHome);
    elPrefShowHint.checked = Boolean(settings.showCleanHint);
    elPrefSlashSearch.checked = Boolean(settings.slashSearchShortcut);

    renderTabs();
    renderSitePanel();
    renderKeywordPanel();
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

  elKeywordBtn.addEventListener("click", () => {
    activeView = activeView === "keywords" ? "sites" : "keywords";
    renderKeywordPanel();
  });

  elBtnKeywordBack.addEventListener("click", () => {
    activeView = "sites";
    renderKeywordPanel();
  });

  elKeywordEnabledToggle.addEventListener("change", async () => {
    settings.keywordBlockEnabled = elKeywordEnabledToggle.checked;
    await persistAndBroadcast(settings);
    renderKeywordPanel();
  });

  elKeywordTextarea.addEventListener("input", () => {
    updateKeywordStatusFromTextarea();
  });

  elBtnKeywordClear.addEventListener("click", async () => {
    elKeywordTextarea.value = "";
    settings.keywordRules = [];
    await persistAndBroadcast(settings);
    updateKeywordStatusFromTextarea();
    renderKeywordPanel();
  });

  elBtnKeywordSave.addEventListener("click", async () => {
    const { validRules, errors } = updateKeywordStatusFromTextarea();
    if (errors.length > 0) return;
    settings.keywordRules = Config.normalizeKeywordRules(validRules);
    await persistAndBroadcast(settings);
    elKeywordStatus.textContent = `已保存并应用 ${settings.keywordRules.length} 条规则`;
    elKeywordStatus.classList.remove("is-error");
    renderKeywordPanel();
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

  elPrefCleanSearch.addEventListener("change", async () => {
    settings.cleanSearchHome = elPrefCleanSearch.checked;
    await persistAndBroadcast(settings);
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
