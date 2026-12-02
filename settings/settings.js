/* global FeedFocusConfig */
(() => {
  "use strict";

  const Config = globalThis.FeedFocusConfig;
  if (!Config) return;

  const SECTIONS = ["general", "sites", "blocking", "about"];

  let settings = Config.cloneDefaultSettings();
  let saveStatusTimer = null;
  const dirtyEditors = new Set();
  const dirtyThresholds = new Set();

  const elSaveStatus = document.getElementById("save-status");
  const elGlobalEnabled = document.getElementById("global-enabled");
  const elThemeSelect = document.getElementById("theme-select");
  const elSlashSearch = document.getElementById("slash-search");
  const elShowHint = document.getElementById("show-hint");
  const elSitesList = document.getElementById("sites-list");
  const elBtnResetAllSites = document.getElementById("btn-reset-all-sites");

  // Deep filter controls
  const elKeywordEnabled = document.getElementById("keyword-enabled");
  const elFilterDisplayMode = document.getElementById("filter-display-mode");
  const elFilterOnlyType = document.getElementById("filter-only-type");
  const elFilterMaskWords = document.getElementById("filter-mask-words");
  const elFilterSkipLibrary = document.getElementById("filter-skip-library");
  const elFilterTrendingItems = document.getElementById("filter-trending-items");

  const elMinDuration = document.getElementById("min-duration-input");
  const elMaxDuration = document.getElementById("max-duration-input");
  const elMinViews = document.getElementById("min-views-input");

  const elBiliHideNonVideo = document.getElementById("bili-hide-nonvideo");
  const elBiliBlockCharging = document.getElementById("bili-block-charging");
  const elBiliBlockPortrait = document.getElementById("bili-block-portrait");
  const elBiliMaxFavCoin = document.getElementById("bili-max-fav-coin");
  const elBiliMinLikeRate = document.getElementById("bili-min-like-rate");
  const elBiliMinCoinRate = document.getElementById("bili-min-coin-rate");
  const elBiliMinUpLevel = document.getElementById("bili-min-up-level");
  const elBiliMinUpFans = document.getElementById("bili-min-up-fans");
  const elBiliBlockFilteredComments = document.getElementById("bili-block-filtered-comments");

  const elBtnKeywordClear = document.getElementById("btn-keyword-clear");
  const elBtnKeywordSave = document.getElementById("btn-keyword-save");

  const RULE_EDITORS = [
    {
      key: "titleRules",
      el: document.getElementById("keyword-textarea"),
      statusEl: document.getElementById("keyword-status"),
      unitLabel: "条有效规则",
      prefixCurrent: true,
      doubleTag: false,
    },
    {
      key: "authorRules",
      el: document.getElementById("author-rules-textarea"),
      statusEl: document.getElementById("author-rules-status"),
      unitLabel: "条规则",
      doubleTag: false,
    },
    {
      key: "whitelistAuthors",
      el: document.getElementById("whitelist-textarea"),
      statusEl: document.getElementById("whitelist-status"),
      unitLabel: "条白名单",
      doubleTag: false,
    },
    {
      key: "biliTagRules",
      el: document.getElementById("bili-tag-textarea"),
      statusEl: document.getElementById("bili-tag-status"),
      unitLabel: "条标签规则",
      doubleTag: false,
    },
    {
      key: "biliDoubleTagRules",
      el: document.getElementById("bili-double-tag-textarea"),
      statusEl: document.getElementById("bili-double-tag-status"),
      unitLabel: "条双重标签规则",
      doubleTag: true,
    },
    {
      key: "biliPartitionRules",
      el: document.getElementById("bili-partition-textarea"),
      statusEl: document.getElementById("bili-partition-status"),
      unitLabel: "条分区规则",
      doubleTag: false,
    },
    {
      key: "biliUpSignRules",
      el: document.getElementById("bili-up-sign-textarea"),
      statusEl: document.getElementById("bili-up-sign-status"),
      unitLabel: "条简介规则",
      doubleTag: false,
    },
    {
      key: "biliTopCommentRules",
      el: document.getElementById("bili-top-comment-textarea"),
      statusEl: document.getElementById("bili-top-comment-status"),
      unitLabel: "条置顶评论规则",
      doubleTag: false,
    },
  ];

  // About controls
  const elBtnExport = document.getElementById("btn-export");
  const elBtnImport = document.getElementById("btn-import");
  const elImportFileInput = document.getElementById("import-file-input");
  const elExtVersion = document.getElementById("ext-version");

  function showSavedStatus(text = "已保存") {
    elSaveStatus.textContent = text;
    if (saveStatusTimer) clearTimeout(saveStatusTimer);
    saveStatusTimer = setTimeout(() => {
      elSaveStatus.textContent = "";
    }, 2200);
  }

  function syncLegacyKeywordMirror() {
    if (!settings.filter) {
      settings.filter = Config.createDefaultFilterConfig();
    }
    settings.keywordBlockEnabled = Boolean(settings.filter.enabled);
    settings.keywordRules = [...(settings.filter.titleRules || [])];
  }

  async function persistAndBroadcast(nextSettings, statusText = "已保存") {
    syncLegacyKeywordMirror();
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
    showSavedStatus(statusText);
  }

  function applyThemeAndMask() {
    document.documentElement.setAttribute("data-theme", settings.theme || "auto");
    document.documentElement.setAttribute(
      "data-mask-words",
      String(Boolean(settings.filter?.maskWordsInSettings))
    );
  }

  function activateSectionFromHash() {
    const raw = (location.hash || "#general").slice(1);
    const active = SECTIONS.includes(raw) ? raw : "general";
    for (const id of SECTIONS) {
      const sec = document.getElementById(id);
      if (sec) sec.hidden = id !== active;
      const link = document.querySelector(`.side-nav a[data-section="${id}"]`);
      if (link) {
        if (id === active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
    }
    window.scrollTo(0, 0);
  }

  function validateRuleEditor(editor) {
    const rawText = editor.el ? editor.el.value : "";
    const lines = rawText.split(/\r?\n/);
    const validRules = [];
    const errors = [];
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const parsed = editor.doubleTag
        ? Config.parseDoubleTagRuleLine(trimmed)
        : Config.parseKeywordRuleLine(trimmed);
      if (parsed && parsed.valid) {
        validRules.push(parsed.raw);
      } else if (parsed) {
        errors.push(`第 ${idx + 1} 行无效：${parsed.error}`);
      }
    });

    if (editor.statusEl) {
      if (errors.length > 0) {
        editor.statusEl.textContent = errors[0];
        editor.statusEl.classList.add("is-error");
      } else {
        editor.statusEl.textContent = editor.prefixCurrent
          ? `当前共 ${validRules.length} ${editor.unitLabel}`
          : `${validRules.length} ${editor.unitLabel}`;
        editor.statusEl.classList.remove("is-error");
      }
    }
    return { validRules, errors };
  }

  function readNumInput(el) {
    if (!el) return 0;
    const raw = el.value.trim();
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function setNumInput(el, val) {
    if (!el || document.activeElement === el || dirtyThresholds.has(el.id)) return;
    el.value = val && Number(val) > 0 ? String(val) : "";
  }

  function renderSitesList() {
    elSitesList.innerHTML = "";
    for (const siteId of Config.SITE_ORDER) {
      const meta = Config.SITES[siteId];
      const siteCfg = settings.sites[siteId];
      const modules = siteCfg?.modules || {};
      const enabledCount = meta.modules.filter((m) => modules[m.key] === true).length;

      const row = document.createElement("div");
      row.className = "site-row";

      const info = document.createElement("div");
      info.className = "site-row-info";

      const title = document.createElement("div");
      title.className = "site-row-title";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = meta.name;
      const domainSpan = document.createElement("span");
      domainSpan.className = "site-row-domain";
      domainSpan.textContent = meta.domainsLabel;
      title.append(nameSpan, domainSpan);

      const metaText = document.createElement("div");
      metaText.className = "site-row-meta";
      metaText.textContent = siteCfg?.enabled
        ? `已开启 ${enabledCount} / ${meta.modules.length} 项屏蔽`
        : "当前已暂停此站点屏蔽";

      info.append(title, metaText);

      const actions = document.createElement("div");
      actions.className = "site-row-actions";

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "btn";
      resetBtn.textContent = "恢复默认";
      resetBtn.addEventListener("click", async () => {
        settings.sites[siteId] = Config.createDefaultSiteConfig(siteId);
        await persistAndBroadcast(settings, `已重置 ${meta.shortName}`);
        render();
      });

      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.className = "switch";
      toggle.setAttribute("role", "switch");
      toggle.dataset.siteToggle = siteId;
      toggle.checked = Boolean(siteCfg?.enabled);
      toggle.setAttribute("aria-label", `启用 ${meta.name}`);
      toggle.addEventListener("change", async () => {
        settings.sites[siteId].enabled = toggle.checked;
        await persistAndBroadcast(settings);
        render();
      });

      actions.append(resetBtn, toggle);
      row.append(info, actions);
      elSitesList.appendChild(row);
    }
  }

  function render() {
    applyThemeAndMask();
    const f = settings.filter || Config.createDefaultFilterConfig();

    elGlobalEnabled.checked = Boolean(settings.globalEnabled);
    elThemeSelect.value = settings.theme || "auto";
    elSlashSearch.checked = Boolean(settings.slashSearchShortcut);
    elShowHint.checked = Boolean(settings.showCleanHint);

    elKeywordEnabled.checked = Boolean(f.enabled);
    elFilterDisplayMode.value = f.displayMode === "hide" ? "hide" : "overlay";
    elFilterOnlyType.checked = Boolean(f.overlayOnlyShowType);
    elFilterMaskWords.checked = Boolean(f.maskWordsInSettings);
    elFilterSkipLibrary.checked = Boolean(f.skipUserLibraryPages);
    elFilterTrendingItems.checked = Boolean(f.filterTrendingItems);

    setNumInput(elMinDuration, f.minDurationSec);
    setNumInput(elMaxDuration, f.maxDurationSec);
    setNumInput(elMinViews, f.minViews);

    elBiliHideNonVideo.checked = Boolean(f.biliHideNonVideo);
    elBiliBlockCharging.checked = Boolean(f.biliBlockCharging);
    elBiliBlockPortrait.checked = Boolean(f.biliBlockPortrait);
    setNumInput(elBiliMaxFavCoin, f.biliMaxFavCoinRatio);
    setNumInput(elBiliMinLikeRate, f.biliMinLikeRate);
    setNumInput(elBiliMinCoinRate, f.biliMinCoinRate);
    setNumInput(elBiliMinUpLevel, f.biliMinUpLevel);
    setNumInput(elBiliMinUpFans, f.biliMinUpFans);
    elBiliBlockFilteredComments.checked = Boolean(f.biliBlockFilteredComments);

    for (const editor of RULE_EDITORS) {
      if (editor.el && document.activeElement !== editor.el && !dirtyEditors.has(editor.key)) {
        editor.el.value = (f[editor.key] || []).join("\n");
        validateRuleEditor(editor);
      }
    }

    renderSitesList();
  }

  // General bindings
  elGlobalEnabled.addEventListener("change", async () => {
    settings.globalEnabled = elGlobalEnabled.checked;
    await persistAndBroadcast(settings);
  });

  elThemeSelect.addEventListener("change", async () => {
    settings.theme = elThemeSelect.value;
    applyThemeAndMask();
    await persistAndBroadcast(settings);
  });

  elSlashSearch.addEventListener("change", async () => {
    settings.slashSearchShortcut = elSlashSearch.checked;
    await persistAndBroadcast(settings);
  });

  elShowHint.addEventListener("change", async () => {
    settings.showCleanHint = elShowHint.checked;
    await persistAndBroadcast(settings);
  });

  elBtnResetAllSites.addEventListener("click", async () => {
    for (const siteId of Config.SITE_ORDER) {
      settings.sites[siteId] = Config.createDefaultSiteConfig(siteId);
    }
    await persistAndBroadcast(settings, "已重置全部站点");
    render();
  });

  // Deep filter immediate switch/select/number bindings
  elKeywordEnabled.addEventListener("change", async () => {
    settings.filter.enabled = elKeywordEnabled.checked;
    await persistAndBroadcast(settings);
  });

  elFilterDisplayMode.addEventListener("change", async () => {
    settings.filter.displayMode = elFilterDisplayMode.value === "hide" ? "hide" : "overlay";
    await persistAndBroadcast(settings);
  });

  elFilterOnlyType.addEventListener("change", async () => {
    settings.filter.overlayOnlyShowType = elFilterOnlyType.checked;
    await persistAndBroadcast(settings);
  });

  elFilterMaskWords.addEventListener("change", async () => {
    settings.filter.maskWordsInSettings = elFilterMaskWords.checked;
    applyThemeAndMask();
    await persistAndBroadcast(settings);
  });

  elFilterSkipLibrary.addEventListener("change", async () => {
    settings.filter.skipUserLibraryPages = elFilterSkipLibrary.checked;
    await persistAndBroadcast(settings);
  });

  elFilterTrendingItems.addEventListener("change", async () => {
    settings.filter.filterTrendingItems = elFilterTrendingItems.checked;
    await persistAndBroadcast(settings);
  });

  elBiliHideNonVideo.addEventListener("change", async () => {
    settings.filter.biliHideNonVideo = elBiliHideNonVideo.checked;
    await persistAndBroadcast(settings);
  });

  elBiliBlockCharging.addEventListener("change", async () => {
    settings.filter.biliBlockCharging = elBiliBlockCharging.checked;
    await persistAndBroadcast(settings);
  });

  elBiliBlockPortrait.addEventListener("change", async () => {
    settings.filter.biliBlockPortrait = elBiliBlockPortrait.checked;
    await persistAndBroadcast(settings);
  });

  elBiliBlockFilteredComments.addEventListener("change", async () => {
    settings.filter.biliBlockFilteredComments = elBiliBlockFilteredComments.checked;
    await persistAndBroadcast(settings);
  });

  function collectThresholdsIntoFilter() {
    settings.filter.minDurationSec = Math.round(readNumInput(elMinDuration));
    settings.filter.maxDurationSec = Math.round(readNumInput(elMaxDuration));
    settings.filter.minViews = Math.round(readNumInput(elMinViews));
    settings.filter.biliMaxFavCoinRatio = readNumInput(elBiliMaxFavCoin);
    settings.filter.biliMinLikeRate = readNumInput(elBiliMinLikeRate);
    settings.filter.biliMinCoinRate = readNumInput(elBiliMinCoinRate);
    settings.filter.biliMinUpLevel = Math.min(6, Math.round(readNumInput(elBiliMinUpLevel)));
    settings.filter.biliMinUpFans = Math.round(readNumInput(elBiliMinUpFans));
  }

  for (const numEl of [
    elMinDuration,
    elMaxDuration,
    elMinViews,
    elBiliMaxFavCoin,
    elBiliMinLikeRate,
    elBiliMinCoinRate,
    elBiliMinUpLevel,
    elBiliMinUpFans,
  ]) {
    numEl.addEventListener("input", () => {
      dirtyThresholds.add(numEl.id);
    });
    numEl.addEventListener("change", async () => {
      dirtyThresholds.delete(numEl.id);
      collectThresholdsIntoFilter();
      await persistAndBroadcast(settings);
    });
  }

  for (const editor of RULE_EDITORS) {
    editor.el.addEventListener("input", () => {
      dirtyEditors.add(editor.key);
      validateRuleEditor(editor);
    });
  }

  async function saveAllFilterRules() {
    let totalRules = 0;
    let hasError = false;
    const nextLists = {};

    for (const editor of RULE_EDITORS) {
      const { validRules, errors } = validateRuleEditor(editor);
      if (errors.length > 0) {
        hasError = true;
      } else {
        const normalized = Config.normalizeKeywordRules(validRules);
        nextLists[editor.key] = normalized;
        totalRules += normalized.length;
      }
    }

    if (hasError) {
      showSavedStatus("存在格式错误的规则，请修正后重试");
      return;
    }

    collectThresholdsIntoFilter();
    dirtyThresholds.clear();
    dirtyEditors.clear();
    for (const [k, v] of Object.entries(nextLists)) {
      settings.filter[k] = v;
    }
    await persistAndBroadcast(settings, `已保存过滤规则（共 ${totalRules} 条文本规则）`);
  }

  elBtnKeywordSave.addEventListener("click", saveAllFilterRules);

  elBtnKeywordClear.addEventListener("click", async () => {
    dirtyEditors.clear();
    for (const editor of RULE_EDITORS) {
      editor.el.value = "";
      settings.filter[editor.key] = [];
      validateRuleEditor(editor);
    }
    await persistAndBroadcast(settings, "已清空文本规则");
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      const blockingSec = document.getElementById("blocking");
      if (blockingSec && !blockingSec.hidden) {
        e.preventDefault();
        saveAllFilterRules();
      }
    }
  });

  // Export & Import (supports both FeedFocus JSON and tjxwork Userscript JSON)
  elBtnExport.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "feed-focus-settings.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showSavedStatus("已导出配置");
  });

  elBtnImport.addEventListener("click", () => {
    elImportFileInput.value = "";
    elImportFileInput.click();
  });

  elImportFileInput.addEventListener("change", async () => {
    const file = elImportFileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      dirtyEditors.clear();
      dirtyThresholds.clear();
      const convertedExternal = Config.convertExternalConfig(parsed, settings);
      if (convertedExternal) {
        await persistAndBroadcast(convertedExternal, "已兼容导入油猴屏蔽脚本配置");
      } else {
        const merged = Config.mergeWithDefaults(parsed);
        await persistAndBroadcast(merged, "已导入配置");
      }
      render();
    } catch {
      showSavedStatus("导入失败：JSON 格式无效");
    }
  });

  window.addEventListener("hashchange", activateSectionFromHash);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if ((areaName !== "local" && areaName !== "sync") || !changes[Config.STORAGE_KEY]) return;
    settings = Config.mergeWithDefaults(changes[Config.STORAGE_KEY].newValue);
    render();
  });

  document.addEventListener("DOMContentLoaded", async () => {
    const manifest = chrome.runtime.getManifest?.();
    if (elExtVersion && manifest?.version) {
      elExtVersion.textContent = `v${manifest.version}`;
    }
    activateSectionFromHash();
    const { merged } = await Config.readSettingsFromStorage();
    settings = merged;
    render();
  });
})();
