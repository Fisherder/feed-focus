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

  const TITLE_NOTIF_MODULE_BY_SITE = {
    youtube: "notifications",
    xiaohongshu: "notification_badge",
    zhihu: "notification_badge",
    twitter: "notification_badge",
    bilibili: "nav_distractions",
  };

  const TITLE_UNREAD_RE = /^(?:\(\d+\+?\)|（\d+\+?）|\[\d+\+?\])\s+/;
  const KEYWORD_BLOCKED_CLASS = "ff-keyword-blocked-card";
  const XHS_CLEAN_SEARCH_URL = "https://www.xiaohongshu.com/browser_extension";
  const XHS_REDIRECT_GUARD_KEY = "__ff_xhs_cs_redirect_ts__";
  const XHS_REDIRECT_BYPASS_KEY = "__ff_xhs_cs_bypass__";

  let currentSiteState = null;
  let lastHref = location.href;
  let revealed = false;
  let failSafeTimer = null;
  let placeholderObserver = null;
  let placeholderRaf = 0;
  let bannerPendingObserver = null;
  let bannerAutoDismissTimer = null;
  let bannerDismissedForVisit = false;
  let titleObserver = null;
  let lastStrippedTitlePrefix = "";
  let keywordObserver = null;
  let keywordRaf = 0;
  let compiledKeywordRules = [];
  let xhsSidebarObserver = null;
  let xhsSidebarObservedNode = null;
  let xhsSidebarRaf = 0;
  let xhsCleanSearchAutoFocused = false;
  let xhsCleanSearchFocusObserver = null;
  let ytAutoplayObserver = null;
  let ytAutoplayRaf = 0;
  let ytLogoObserver = null;
  let ytLogoPatched = false;
  let biliEndingObserver = null;

  function extractSiteState(settings) {
    return {
      version: Config.SCHEMA_VERSION,
      globalEnabled: Boolean(settings.globalEnabled),
      showCleanHint: Boolean(settings.showCleanHint),
      slashSearchShortcut: Boolean(settings.slashSearchShortcut),
      keywordBlockEnabled: Boolean(settings.keywordBlockEnabled),
      keywordRules: Array.isArray(settings.keywordRules) ? settings.keywordRules : [],
      site: settings.sites?.[siteId] || Config.createDefaultSiteConfig(siteId),
    };
  }

  function isExtensionActiveForSite(siteState) {
    return Boolean(siteState?.globalEnabled && siteState?.site?.enabled);
  }

  function isModuleActive(siteState, moduleKey) {
    return isExtensionActiveForSite(siteState) && siteState?.site?.modules?.[moduleKey] === true;
  }

  function readLocalCache() {
    try {
      const raw = localStorage.getItem(Config.CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        parsed.version !== Config.SCHEMA_VERSION ||
        !parsed.site
      ) {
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

  /* ---- 1. Search placeholder cleaner (supports both <input> & <textarea>) ---- */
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

    const shouldSuppress = isModuleActive(siteState, placeholderMod);
    if (shouldSuppress) {
      clearSearchInputs();
      if (!placeholderObserver && root) {
        placeholderObserver = new MutationObserver(() => {
          if (placeholderRaf) return;
          placeholderRaf = requestAnimationFrame(() => {
            placeholderRaf = 0;
            if (!isModuleActive(currentSiteState, placeholderMod)) {
              restoreSearchInputs();
              return;
            }
            clearSearchInputs();
          });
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

  /* ---- 2. Title unread counter cleaner (Unhook-inspired) ---- */
  function stripTitleUnreadCount() {
    const titleEl = document.querySelector("title");
    const raw = titleEl ? titleEl.textContent || "" : document.title || "";
    const match = TITLE_UNREAD_RE.exec(raw);
    if (match) {
      lastStrippedTitlePrefix = match[0];
      const cleaned = raw.replace(TITLE_UNREAD_RE, "");
      if (document.title !== cleaned) {
        document.title = cleaned;
      }
    }
  }

  function restoreTitleUnreadCount() {
    if (titleObserver) {
      titleObserver.disconnect();
      titleObserver = null;
    }
    if (lastStrippedTitlePrefix && document.title && !TITLE_UNREAD_RE.test(document.title)) {
      document.title = `${lastStrippedTitlePrefix}${document.title}`;
    }
    lastStrippedTitlePrefix = "";
  }

  function syncTitleNotifications(siteState) {
    const modKey = TITLE_NOTIF_MODULE_BY_SITE[siteId];
    if (!modKey) return;
    if (isModuleActive(siteState, modKey)) {
      stripTitleUnreadCount();
      if (!titleObserver) {
        const titleEl = document.querySelector("title") || document.head;
        if (titleEl) {
          titleObserver = new MutationObserver(() => {
            if (!isModuleActive(currentSiteState, modKey)) {
              restoreTitleUnreadCount();
              return;
            }
            stripTitleUnreadCount();
          });
          titleObserver.observe(titleEl, {
            childList: true,
            characterData: true,
            subtree: true,
          });
        }
      }
    } else {
      restoreTitleUnreadCount();
    }
  }

  /* ---- 3. Cross-platform keyword/regex card blocker (BiliFocus-inspired) ---- */
  function extractCardTitle(card) {
    if (!siteMeta.cardSelectors?.title) return "";
    const titleEl = card.querySelector(siteMeta.cardSelectors.title);
    if (titleEl) {
      const titleAttr = titleEl.getAttribute("title");
      if (titleAttr && titleAttr.trim()) return titleAttr.trim();
      const text = titleEl.textContent;
      if (text && text.trim()) return text.trim();
    }
    return "";
  }

  function clearKeywordBlockedCards() {
    document.querySelectorAll(`.${KEYWORD_BLOCKED_CLASS}`).forEach((card) => {
      card.classList.remove(KEYWORD_BLOCKED_CLASS);
      card.removeAttribute("data-ff-kw-label");
    });
  }

  function runKeywordBlockingScan() {
    if (
      !siteMeta.cardSelectors?.item ||
      !isExtensionActiveForSite(currentSiteState) ||
      !currentSiteState?.keywordBlockEnabled ||
      compiledKeywordRules.length === 0
    ) {
      clearKeywordBlockedCards();
      return;
    }

    const cards = Array.from(document.querySelectorAll(siteMeta.cardSelectors.item));
    for (const card of cards) {
      if (
        siteId === "bilibili" &&
        card.matches(".bili-video-card") &&
        card.closest(".bili-feed-card")
      ) {
        continue;
      }
      const title = extractCardTitle(card);
      const matched =
        Boolean(title) &&
        compiledKeywordRules.some(({ regex }) => {
          regex.lastIndex = 0;
          return regex.test(title);
        });
      if (matched) {
        card.classList.add(KEYWORD_BLOCKED_CLASS);
        card.setAttribute("data-ff-kw-label", "已按关键词屏蔽");
      } else if (card.classList.contains(KEYWORD_BLOCKED_CLASS)) {
        card.classList.remove(KEYWORD_BLOCKED_CLASS);
        card.removeAttribute("data-ff-kw-label");
      }
    }
  }

  function scheduleKeywordScan() {
    if (keywordRaf) return;
    keywordRaf = requestAnimationFrame(() => {
      keywordRaf = 0;
      runKeywordBlockingScan();
    });
  }

  function syncKeywordBlocking(siteState) {
    const active =
      isExtensionActiveForSite(siteState) &&
      Boolean(siteState.keywordBlockEnabled) &&
      Array.isArray(siteState.keywordRules) &&
      siteState.keywordRules.length > 0;

    compiledKeywordRules = active ? Config.compileKeywordRules(siteState.keywordRules) : [];

    if (!active || compiledKeywordRules.length === 0) {
      if (keywordObserver) {
        keywordObserver.disconnect();
        keywordObserver = null;
      }
      clearKeywordBlockedCards();
      return;
    }

    if (document.body) {
      scheduleKeywordScan();
    }
    if (!keywordObserver && root) {
      keywordObserver = new MutationObserver(() => scheduleKeywordScan());
      keywordObserver.observe(root, {
        childList: true,
        subtree: true,
      });
    }
  }

  /* ---- 4. Xiaohongshu sidebar semantic tagger (handles AI-mode / login-state DOM variants) ---- */
  function classifyXhsSidebarItem(el) {
    const anchor = el.matches("a") ? el : el.querySelector("a");
    const href = (anchor?.getAttribute("href") || "").toLowerCase();
    const useEl = el.querySelector("use");
    const iconHref = (
      useEl?.getAttribute("href") ||
      useEl?.getAttribute("xlink:href") ||
      ""
    ).toLowerCase();
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();

    if (
      href.includes("/ai_chat") ||
      iconHref.includes("#aichatnormal") ||
      text === "点点" ||
      /^点点\s*ai$/i.test(text)
    ) {
      return "diandian";
    }
    if (href.includes("/red_video") || iconHref.endsWith("#red") || text === "RED") {
      return "red";
    }
    if (href.includes("/livelist") || iconHref.endsWith("#live") || text === "直播") {
      return "live";
    }
    if (
      href.includes("creator.xiaohongshu.com") ||
      iconHref.endsWith("#creator") ||
      text === "发布"
    ) {
      return "publish";
    }
    if (
      href.includes("/notification") ||
      anchor?.getAttribute("title") === "通知" ||
      iconHref.endsWith("#notification") ||
      text === "通知"
    ) {
      return "notification";
    }
    if (href.includes("/chat") || iconHref.endsWith("#im_chat_tab") || text === "消息") {
      return "messages";
    }
    if (
      el.classList.contains("bottom-menu-component") ||
      href.includes("/user/profile") ||
      iconHref.endsWith("#me") ||
      text === "我"
    ) {
      return "profile";
    }
    return "";
  }

  function tagXiaohongshuSidebar() {
    if (siteId !== "xiaohongshu") return;
    const sideBar = document.querySelector(".side-bar");
    if (!sideBar) return;

    const items = sideBar.querySelectorAll(
      ".channel-list-content > li, .channel-list-content > div.bottom-menu-component, .channel-list > li"
    );
    items.forEach((el) => {
      const tag = classifyXhsSidebarItem(el);
      if (tag) {
        if (el.getAttribute("data-ff-xhs-nav") !== tag) {
          el.setAttribute("data-ff-xhs-nav", tag);
        }
      }
    });

    const moreBlock = sideBar.querySelector("#explore-guide-menu, .information-container");
    if (moreBlock && moreBlock.getAttribute("data-ff-xhs-nav") !== "more") {
      moreBlock.setAttribute("data-ff-xhs-nav", "more");
    }
  }

  function scheduleXhsSidebarTag() {
    if (xhsSidebarRaf) return;
    xhsSidebarRaf = requestAnimationFrame(() => {
      xhsSidebarRaf = 0;
      tagXiaohongshuSidebar();
    });
  }

  function syncXiaohongshuSidebar(siteState) {
    if (siteId !== "xiaohongshu") return;
    if (!isExtensionActiveForSite(siteState)) {
      if (xhsSidebarObserver) {
        xhsSidebarObserver.disconnect();
        xhsSidebarObserver = null;
        xhsSidebarObservedNode = null;
      }
      return;
    }

    tagXiaohongshuSidebar();
    const target = document.querySelector(".side-bar") || root;
    if (!target) return;
    if (xhsSidebarObserver && xhsSidebarObservedNode === target) return;

    if (xhsSidebarObserver) {
      xhsSidebarObserver.disconnect();
    }
    xhsSidebarObservedNode = target;
    xhsSidebarObserver = new MutationObserver(() => {
      scheduleXhsSidebarTag();
      if (xhsSidebarObservedNode === root && document.querySelector(".side-bar")) {
        syncXiaohongshuSidebar(currentSiteState);
      }
    });
    xhsSidebarObserver.observe(target, { childList: true, subtree: true });
  }

  function syncXiaohongshuCleanSearch(siteState) {
    if (siteId !== "xiaohongshu") return;
    const active = isModuleActive(siteState, "clean_search_home");
    if (!active) return;

    const path = (location.pathname || "/").toLowerCase();
    const isHomePath = path === "/" || path === "/explore" || path === "/explore/";

    if (isHomePath) {
      const params = new URLSearchParams(location.search);
      // Clicking the top-left Logo on /browser_extension links to /explore?source=xhs_extension:
      // allow bypassing redirection so the user can visit the original home/sidebar without loops.
      if (params.get("source") === "xhs_extension") {
        return;
      }
      try {
        if (sessionStorage.getItem(XHS_REDIRECT_BYPASS_KEY) === "1") {
          return;
        }
        const lastTs = Number(sessionStorage.getItem(XHS_REDIRECT_GUARD_KEY) || "0");
        if (lastTs > 0 && Date.now() - lastTs < 3000) {
          // Bounced back within 3s (e.g. route unavailable or login gate): stop redirecting this session
          sessionStorage.setItem(XHS_REDIRECT_BYPASS_KEY, "1");
          return;
        }
        sessionStorage.setItem(XHS_REDIRECT_GUARD_KEY, String(Date.now()));
      } catch {
        // Ignore sessionStorage restrictions
      }
      location.replace(XHS_CLEAN_SEARCH_URL);
      return;
    }

    if (path.startsWith("/browser_extension")) {
      try {
        sessionStorage.removeItem(XHS_REDIRECT_GUARD_KEY);
      } catch {
        // Ignore
      }
      const tryFocus = () => {
        if (xhsCleanSearchAutoFocused) return true;
        const input = document.querySelector("input.xhs-be-search-input");
        if (input instanceof HTMLInputElement) {
          xhsCleanSearchAutoFocused = true;
          if (!document.activeElement || document.activeElement === document.body) {
            input.focus({ preventScroll: true });
          }
          if (xhsCleanSearchFocusObserver) {
            xhsCleanSearchFocusObserver.disconnect();
            xhsCleanSearchFocusObserver = null;
          }
          return true;
        }
        return false;
      };
      if (!tryFocus() && !xhsCleanSearchFocusObserver && root) {
        xhsCleanSearchFocusObserver = new MutationObserver(() => {
          tryFocus();
        });
        xhsCleanSearchFocusObserver.observe(root, { childList: true, subtree: true });
        setTimeout(() => {
          if (xhsCleanSearchFocusObserver) {
            xhsCleanSearchFocusObserver.disconnect();
            xhsCleanSearchFocusObserver = null;
          }
        }, 5000);
      }
    }
  }

  /* ---- 5. Bilibili ending overlay cancel/countdown protector (BiliFocus-inspired) ---- */
  function preserveBiliEndingCancelControls() {
    const cancelBtn = document.querySelector(".bpx-player-ending-related-item-cancel");
    const countdown = document.querySelector(".bpx-player-ending-related-item-countdown");
    if (cancelBtn instanceof HTMLElement) {
      cancelBtn.style.visibility = "visible";
      cancelBtn.style.pointerEvents = "auto";
    }
    if (countdown instanceof HTMLElement) {
      countdown.style.visibility = "visible";
      countdown.style.pointerEvents = "auto";
    }
  }

  function syncBiliEndingOverlay(siteState) {
    if (siteId !== "bilibili") return;
    const active =
      isModuleActive(siteState, "video_recom") && root.dataset.ffPage === "watch";
    if (!active) {
      if (biliEndingObserver) {
        biliEndingObserver.disconnect();
        biliEndingObserver = null;
      }
      return;
    }
    preserveBiliEndingCancelControls();
    const panel = document.querySelector(".bpx-player-ending-panel");
    if (panel && !biliEndingObserver) {
      biliEndingObserver = new MutationObserver(() => preserveBiliEndingCancelControls());
      biliEndingObserver.observe(panel, { childList: true, subtree: true });
    }
  }

  /* ---- 6. YouTube Autoplay disabler & Home -> Subscriptions redirect (Unhook-inspired) ---- */
  function disableYouTubeAutoplayButton() {
    const desktopBtn = document.querySelector(".ytp-autonav-toggle-button");
    if (desktopBtn instanceof HTMLElement && desktopBtn.getAttribute("aria-checked") === "true") {
      desktopBtn.click();
    }
    const mobileBtn = document.querySelector(".ytm-autonav-toggle-button-container");
    if (mobileBtn instanceof HTMLElement && mobileBtn.getAttribute("aria-pressed") === "true") {
      mobileBtn.click();
    }
  }

  function syncYouTubeAutoplay(siteState) {
    if (siteId !== "youtube") return;
    const active =
      isModuleActive(siteState, "disable_autoplay") && root.dataset.ffPage === "watch";
    if (!active) {
      if (ytAutoplayObserver) {
        ytAutoplayObserver.disconnect();
        ytAutoplayObserver = null;
      }
      return;
    }
    disableYouTubeAutoplayButton();
    if (!ytAutoplayObserver && root) {
      ytAutoplayObserver = new MutationObserver(() => {
        if (ytAutoplayRaf) return;
        ytAutoplayRaf = requestAnimationFrame(() => {
          ytAutoplayRaf = 0;
          if (
            isModuleActive(currentSiteState, "disable_autoplay") &&
            root.dataset.ffPage === "watch"
          ) {
            disableYouTubeAutoplayButton();
          }
        });
      });
      ytAutoplayObserver.observe(document.body || root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-checked", "aria-pressed"],
      });
    }
  }

  function stopLogoPropagation(e) {
    e.stopPropagation();
  }

  function patchYouTubeLogo(enable) {
    const logo = document.querySelector("a#logo");
    if (!logo) return;
    const subsUrl = "/feed/subscriptions";
    if (enable) {
      if (logo.getAttribute("href") !== subsUrl) {
        logo.setAttribute("href", subsUrl);
      }
      if (!ytLogoPatched) {
        logo.addEventListener("click", stopLogoPropagation, true);
        ytLogoPatched = true;
      }
    } else if (ytLogoPatched) {
      logo.removeEventListener("click", stopLogoPropagation, true);
      if (logo.getAttribute("href") === subsUrl) {
        logo.setAttribute("href", "/");
      }
      ytLogoPatched = false;
    }
  }

  function syncYouTubeHomeRedirect(siteState) {
    if (siteId !== "youtube") return;
    const active =
      isModuleActive(siteState, "redirect_home") && isModuleActive(siteState, "home_feed");
    if (active) {
      if (location.pathname === "/" || location.pathname === "") {
        location.replace("https://www.youtube.com/feed/subscriptions");
        return;
      }
      patchYouTubeLogo(true);
      if (!ytLogoObserver) {
        const logo = document.querySelector("a#logo");
        if (logo) {
          ytLogoObserver = new MutationObserver(() => patchYouTubeLogo(true));
          ytLogoObserver.observe(logo, { attributes: true, attributeFilter: ["href"] });
        }
      }
    } else {
      if (ytLogoObserver) {
        ytLogoObserver.disconnect();
        ytLogoObserver = null;
      }
      patchYouTubeLogo(false);
    }
  }

  /* ---- 7. Optional auto-dismiss focus toast ---- */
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
    const isActive = isExtensionActiveForSite(currentSiteState);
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
        if (currentSiteState) {
          syncKeywordBlocking(currentSiteState);
          syncXiaohongshuSidebar(currentSiteState);
          syncXiaohongshuCleanSearch(currentSiteState);
          syncBiliEndingOverlay(currentSiteState);
        }
      }
    });
    bannerPendingObserver.observe(root, { childList: true });
  }

  /* ---- 8. Core State Application ---- */
  function applySiteState(siteState) {
    currentSiteState = siteState;
    const isActive = isExtensionActiveForSite(siteState);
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
    syncXiaohongshuCleanSearch(siteState);
    syncSearchPlaceholders(siteState);
    syncTitleNotifications(siteState);
    syncKeywordBlocking(siteState);
    syncXiaohongshuSidebar(siteState);
    syncBiliEndingOverlay(siteState);
    syncYouTubeAutoplay(siteState);
    syncYouTubeHomeRedirect(siteState);
    scheduleBannerWhenBodyReady();
  }

  function handleRouteChange() {
    if (location.href !== lastHref) {
      lastHref = location.href;
    }
    syncRouteAttribute();
    if (currentSiteState) {
      syncXiaohongshuCleanSearch(currentSiteState);
      syncSearchPlaceholders(currentSiteState);
      syncKeywordBlocking(currentSiteState);
      syncXiaohongshuSidebar(currentSiteState);
      syncBiliEndingOverlay(currentSiteState);
      syncYouTubeAutoplay(currentSiteState);
      syncYouTubeHomeRedirect(currentSiteState);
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
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.focus({ preventScroll: true });
          if (el.value) el.select();
          return true;
        }
      }
    }
    if (fallback) {
      fallback.scrollIntoView({ behavior: "smooth", block: "center" });
      fallback.focus({ preventScroll: true });
      if (fallback.value) fallback.select();
      return true;
    }
    return false;
  }

  async function syncFromAuthoritativeStorage() {
    try {
      const { merged } = await Config.readSettingsFromStorage();
      const nextState = extractSiteState(merged);
      writeLocalCache(nextState);
      applySiteState(nextState);
    } catch {
      // Ignore transient storage errors
    } finally {
      revealPage();
    }
  }

  // ---- Immediate synchronous initialization at document_start ----
  syncRouteAttribute();
  const cachedState = readLocalCache();
  if (cachedState) {
    applySiteState(cachedState);
  } else {
    root.setAttribute("data-ff-preparing", "true");
    failSafeTimer = setTimeout(finishReveal, 180);
  }

  // ---- Async authoritative sync from chrome.storage (local + sync) ----
  syncFromAuthoritativeStorage();

  // ---- Handle BFCache back/forward restore (BiliFocus-inspired) ----
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    revealed = false;
    root.setAttribute("data-ff-preparing", "true");
    failSafeTimer = setTimeout(finishReveal, 180);
    syncFromAuthoritativeStorage();
  });

  // ---- Live reactivity on storage change (local or sync) & direct popup messages ----
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if ((areaName !== "local" && areaName !== "sync") || !changes[Config.STORAGE_KEY]) return;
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
  if (
    typeof window.navigation !== "undefined" &&
    typeof window.navigation.addEventListener === "function"
  ) {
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
          syncTitleNotifications(currentSiteState);
          syncKeywordBlocking(currentSiteState);
          syncXiaohongshuSidebar(currentSiteState);
          syncXiaohongshuCleanSearch(currentSiteState);
          syncBiliEndingOverlay(currentSiteState);
          syncYouTubeAutoplay(currentSiteState);
          syncYouTubeHomeRedirect(currentSiteState);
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
      if (!isExtensionActiveForSite(currentSiteState)) return;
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
