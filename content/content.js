/* global FeedFocusConfig */
(() => {
  "use strict";

  if (globalThis.__feedFocusContentBootstrapped) return;
  globalThis.__feedFocusContentBootstrapped = true;

  const Config = globalThis.FeedFocusConfig;
  if (!Config) return;

  const siteId = Config.detectSiteFromHostname(location.hostname);
  if (!siteId) return;

  const siteMeta = Config.SITES[siteId];
  const root = document.documentElement;
  if (!root || !siteMeta) return;

  const PLACEHOLDER_MODULE_BY_SITE = {
    bilibili: "search_recom",
    zhihu: "search_discover",
    xiaohongshu: "search_suggest",
  };

  let currentSiteState = null;
  let lastHref = location.href;
  let revealed = false;
  let failSafeTimer = null;
  let placeholderObserver = null;
  let bannerPendingObserver = null;
  let bannerAutoDismissTimer = null;
  let bannerDismissedForVisit = false;

  function extractSiteState(settings) {
    return {
      version: 2,
      globalEnabled: Boolean(settings.globalEnabled),
      showCleanHint: Boolean(settings.showCleanHint),
      slashSearchShortcut: Boolean(settings.slashSearchShortcut),
      site: settings.sites?.[siteId] || Config.createDefaultSiteConfig(siteId),
    };
  }

  function readLocalCache() {
    try {
      const raw = localStorage.getItem(Config.CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || parsed.version !== 2 || !parsed.site) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function writeLocalCache(siteState) {
    try {
      localStorage.setItem(Config.CACHE_KEY, JSON.stringify(siteState));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  function finishReveal() {
    if (revealed) return;
    revealed = true;
    if (failSafeTimer) {
      clearTimeout(failSafeTimer);
      failSafeTimer = null;
    }
    root.removeAttribute("data-ff-preparing");
  }

  function revealPage() {
    if (revealed) return;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(finishReveal);
    } else {
      finishReveal();
    }
  }

  function syncRouteAttribute() {
    const page = Config.classifyPageRoute(
      siteId,
      location.pathname,
      location.search,
      location.hostname
    );
    if (root.dataset.ffSite !== siteId) {
      root.dataset.ffSite = siteId;
    }
    if (root.dataset.ffPage !== page) {
      root.dataset.ffPage = page;
    }
    return page;
  }

  function clearSearchInputs() {
    if (!siteMeta.searchSelectors || siteMeta.searchSelectors.length === 0) return;
    const selector = siteMeta.searchSelectors.join(", ");
    const inputs = document.querySelectorAll(selector);
    inputs.forEach((el) => {
      if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return;
      if (el.dataset.ffOrigPlaceholder === undefined) {
        el.dataset.ffOrigPlaceholder = el.getAttribute("placeholder") ?? "";
      }
      if (el.dataset.ffOrigTitle === undefined) {
        el.dataset.ffOrigTitle = el.getAttribute("title") ?? "";
      }
      if (el.getAttribute("placeholder") !== "") {
        el.setAttribute("placeholder", "");
      }
      if (el.hasAttribute("title")) {
        el.removeAttribute("title");
      }
    });
  }

  function restoreSearchInputs() {
    if (placeholderObserver) {
      placeholderObserver.disconnect();
      placeholderObserver = null;
    }
    if (!siteMeta.searchSelectors || siteMeta.searchSelectors.length === 0) return;
    const selector = siteMeta.searchSelectors.join(", ");
    const inputs = document.querySelectorAll(selector);
    inputs.forEach((el) => {
      if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) return;
      if (el.dataset.ffOrigPlaceholder !== undefined) {
        const orig = el.dataset.ffOrigPlaceholder;
        if (orig !== "") {
          el.setAttribute("placeholder", orig);
        } else {
          el.removeAttribute("placeholder");
        }
        delete el.dataset.ffOrigPlaceholder;
      }
      if (el.dataset.ffOrigTitle !== undefined) {
        const origTitle = el.dataset.ffOrigTitle;
        if (origTitle !== "") {
          el.setAttribute("title", origTitle);
        } else {
          el.removeAttribute("title");
        }
        delete el.dataset.ffOrigTitle;
      }
    });
  }

  function syncSearchPlaceholders(siteState) {
    const placeholderMod = PLACEHOLDER_MODULE_BY_SITE[siteId];
    if (!placeholderMod) return;

    const isActive = Boolean(siteState?.globalEnabled && siteState?.site?.enabled);
    const shouldSuppress = isActive && Boolean(siteState?.site?.modules?.[placeholderMod]);

    if (shouldSuppress) {
      clearSearchInputs();
      if (!placeholderObserver && root) {
        placeholderObserver = new MutationObserver(() => {
          const activeNow = Boolean(
            currentSiteState?.globalEnabled && currentSiteState?.site?.enabled
          );
          if (!activeNow || !currentSiteState?.site?.modules?.[placeholderMod]) {
            restoreSearchInputs();
            return;
          }
          clearSearchInputs();
        });
        placeholderObserver.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["placeholder", "title"],
        });
      }
    } else {
      restoreSearchInputs();
    }
  }

  function clearBannerTimer() {
    if (bannerAutoDismissTimer) {
      clearTimeout(bannerAutoDismissTimer);
      bannerAutoDismissTimer = null;
    }
  }

  function removeFocusBanner() {
    clearBannerTimer();
    const existing = document.getElementById("ff-clean-home-banner");
    if (existing) existing.remove();
  }

  function ensureFocusBanner() {
    if (!currentSiteState) return;
    const isActive = Boolean(currentSiteState.globalEnabled && currentSiteState.site?.enabled);
    const hideHome = Boolean(currentSiteState.site?.modules?.home_feed);
    const isHome = root.dataset.ffPage === "home";

    if (!currentSiteState.showCleanHint || !isHome) {
      bannerDismissedForVisit = false;
    }

    if (!isActive || !currentSiteState.showCleanHint || !hideHome || !isHome) {
      removeFocusBanner();
      return;
    }

    if (!document.body || bannerDismissedForVisit) return;
    if (document.getElementById("ff-clean-home-banner")) return;

    const banner = document.createElement("div");
    banner.id = "ff-clean-home-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.title = "点击立即隐藏";

    const dot = document.createElement("span");
    dot.className = "ff-banner-dot";

    const text = document.createElement("span");
    text.className = "ff-banner-text";
    text.textContent = `FeedFocus · 已屏蔽 ${siteMeta.shortName} 首页信息流（按 `;

    const kbd = document.createElement("kbd");
    kbd.className = "ff-banner-kbd";
    kbd.textContent = "/";

    const tail = document.createTextNode(" 搜索）");
    text.append(kbd, tail);

    const dismiss = () => {
      clearBannerTimer();
      bannerDismissedForVisit = true;
      banner.setAttribute("data-ff-dismissed", "true");
    };

    banner.addEventListener("click", dismiss);
    banner.append(dot, text);
    document.body.appendChild(banner);

    clearBannerTimer();
    bannerAutoDismissTimer = setTimeout(dismiss, 2200);
  }

  function scheduleBannerWhenBodyReady() {
    if (document.body) {
      ensureFocusBanner();
      return;
    }
    if (bannerPendingObserver) return;
    bannerPendingObserver = new MutationObserver(() => {
      if (document.body) {
        bannerPendingObserver.disconnect();
        bannerPendingObserver = null;
        ensureFocusBanner();
      }
    });
    bannerPendingObserver.observe(root, { childList: true });
  }

  function applySiteState(siteState) {
    currentSiteState = siteState;
    const isActive = Boolean(siteState.globalEnabled && siteState.site?.enabled);
    const modules = siteState.site?.modules || {};

    root.setAttribute("data-ff-active", String(isActive));
    root.setAttribute("data-ff-hint", String(Boolean(siteState.showCleanHint)));

    for (const mod of siteMeta.modules) {
      const attr = `data-ff-hide-${mod.key}`;
      if (isActive && modules[mod.key] === true) {
        root.setAttribute(attr, "true");
      } else {
        root.removeAttribute(attr);
      }
    }

    syncRouteAttribute();
    syncSearchPlaceholders(siteState);
    scheduleBannerWhenBodyReady();
  }

  function handleRouteChange() {
    if (location.href !== lastHref) {
      lastHref = location.href;
    }
    syncRouteAttribute();
    if (currentSiteState) {
      syncSearchPlaceholders(currentSiteState);
      scheduleBannerWhenBodyReady();
    }
  }

  function isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      return true;
    }
    if (target.isContentEditable) return true;
    return Boolean(target.closest('[contenteditable="true"], [role="textbox"]'));
  }

  function focusSearchInput() {
    if (!siteMeta.searchSelectors) return false;
    let fallback = null;
    for (const sel of siteMeta.searchSelectors) {
      const candidates = document.querySelectorAll(sel);
      for (const el of candidates) {
        if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLTextAreaElement)) continue;
        if (!fallback) fallback = el;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          el.focus({ preventScroll: false });
          if (el.value) el.select();
          return true;
        }
      }
    }
    if (fallback) {
      fallback.focus({ preventScroll: false });
      if (fallback.value) fallback.select();
      return true;
    }
    return false;
  }

  // ---- Immediate synchronous initialization at document_start ----
  syncRouteAttribute();
  const cachedState = readLocalCache();
  if (cachedState) {
    applySiteState(cachedState);
  } else {
    root.setAttribute("data-ff-preparing", "true");
    failSafeTimer = setTimeout(finishReveal, 150);
  }

  // ---- Async authoritative sync from chrome.storage.local ----
  try {
    chrome.storage.local.get([Config.STORAGE_KEY], (result) => {
      if (!chrome.runtime.lastError) {
        const merged = Config.mergeWithDefaults(result && result[Config.STORAGE_KEY]);
        const nextState = extractSiteState(merged);
        writeLocalCache(nextState);
        applySiteState(nextState);
      }
      revealPage();
    });
  } catch {
    revealPage();
  }

  // ---- Live reactivity on storage change & direct popup messages ----
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[Config.STORAGE_KEY]) return;
    const merged = Config.mergeWithDefaults(changes[Config.STORAGE_KEY].newValue);
    const nextState = extractSiteState(merged);
    writeLocalCache(nextState);
    applySiteState(nextState);
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "FF_SETTINGS_UPDATED" && message.settings) {
      const merged = Config.mergeWithDefaults(message.settings);
      const nextState = extractSiteState(merged);
      writeLocalCache(nextState);
      applySiteState(nextState);
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });

  // ---- Isolated-world safe SPA route detection ----
  if (typeof window.navigation !== "undefined" && typeof window.navigation.addEventListener === "function") {
    window.navigation.addEventListener("currententrychange", handleRouteChange);
    window.navigation.addEventListener("navigate", () => setTimeout(handleRouteChange, 30));
  }
  window.addEventListener("popstate", handleRouteChange);
  window.addEventListener("hashchange", handleRouteChange);
  window.addEventListener("yt-navigate-finish", handleRouteChange);
  window.addEventListener("yt-page-data-updated", handleRouteChange);

  setInterval(() => {
    if (location.href !== lastHref) {
      handleRouteChange();
    }
  }, 400);

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        if (currentSiteState) {
          syncSearchPlaceholders(currentSiteState);
          ensureFocusBanner();
        }
      },
      { once: true }
    );
  }

  // ---- Quick-search '/' shortcut ----
  document.addEventListener(
    "keydown",
    (e) => {
      if (!currentSiteState?.globalEnabled || !currentSiteState?.site?.enabled) return;
      if (!currentSiteState?.slashSearchShortcut) return;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
      if (focusSearchInput()) {
        e.preventDefault();
      }
    },
    true
  );
})();
