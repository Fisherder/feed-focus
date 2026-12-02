/* global FeedFocusConfig */
(() => {
  "use strict";

  const Config = globalThis.FeedFocusConfig;
  if (!Config) return;

  const SECTIONS = ["general", "sites", "blocking", "about"];

  let settings = Config.cloneDefaultSettings();
  let saveStatusTimer = null;

  const elSaveStatus = document.getElementById("save-status");
  const elGlobalEnabled = document.getElementById("global-enabled");
  const elThemeSelect = document.getElementById("theme-select");
  const elSlashSearch = document.getElementById("slash-search");
  const elShowHint = document.getElementById("show-hint");
  const elSitesList = document.getElementById("sites-list");
  const elBtnResetAllSites = document.getElementById("btn-reset-all-sites");
  const elKeywordEnabled = document.getElementById("keyword-enabled");
  const elKeywordTextarea = document.getElementById("keyword-textarea");
  const elKeywordStatus = document.getElementById("keyword-status");
  const elBtnKeywordClear = document.getElementById("btn-keyword-clear");
  const elBtnKeywordSave = document.getElementById("btn-keyword-save");
  const elBtnExport = document.getElementById("btn-export");
  const elBtnImport = document.getElementById("btn-import");
  const elImportFileInput = document.getElementById("import-file-input");
  const elExtVersion = document.getElementById("ext-version");

  function showSavedStatus(text = "已保存") {
    elSaveStatus.textContent = text;
    if (saveStatusTimer) clearTimeout(saveStatusTimer);
    saveStatusTimer = setTimeout(() => {
      elSaveStatus.textContent = "";
    }, 2000);
  }

  async function persistAndBroadcast(nextSettings, statusText = "已保存") {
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

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", settings.theme || "auto");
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
    applyTheme();
    elGlobalEnabled.checked = Boolean(settings.globalEnabled);
    elThemeSelect.value = settings.theme || "auto";
    elSlashSearch.checked = Boolean(settings.slashSearchShortcut);
    elShowHint.checked = Boolean(settings.showCleanHint);
    elKeywordEnabled.checked = Boolean(settings.keywordBlockEnabled);

    if (document.activeElement !== elKeywordTextarea) {
      elKeywordTextarea.value = settings.keywordRules.join("\n");
      updateKeywordStatusFromTextarea();
    }

    renderSitesList();
  }

  elGlobalEnabled.addEventListener("change", async () => {
    settings.globalEnabled = elGlobalEnabled.checked;
    await persistAndBroadcast(settings);
  });

  elThemeSelect.addEventListener("change", async () => {
    settings.theme = elThemeSelect.value;
    applyTheme();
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

  elKeywordEnabled.addEventListener("change", async () => {
    settings.keywordBlockEnabled = elKeywordEnabled.checked;
    await persistAndBroadcast(settings);
  });

  elKeywordTextarea.addEventListener("input", () => {
    updateKeywordStatusFromTextarea();
  });

  elBtnKeywordClear.addEventListener("click", async () => {
    elKeywordTextarea.value = "";
    settings.keywordRules = [];
    await persistAndBroadcast(settings, "已清空规则");
    updateKeywordStatusFromTextarea();
  });

  elBtnKeywordSave.addEventListener("click", async () => {
    const { validRules, errors } = updateKeywordStatusFromTextarea();
    if (errors.length > 0) return;
    settings.keywordRules = Config.normalizeKeywordRules(validRules);
    await persistAndBroadcast(settings, `已保存 ${settings.keywordRules.length} 条规则`);
    updateKeywordStatusFromTextarea();
  });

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
      const merged = Config.mergeWithDefaults(parsed);
      await persistAndBroadcast(merged, "已导入配置");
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
