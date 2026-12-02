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

  const TRENDING_ITEM_SELECTORS = {
    bilibili: "div.trending-item, .bili-dyn-search-trendings li",
    zhihu: ".HotItem, .SearchBar-topSearchItem",
    xiaohongshu: ".hotspot-item, .xhs-be-hot-ranking li",
    twitter: "[data-testid='trend']",
  };

  const TITLE_UNREAD_RE = /^(?:\(\d+\+?\)|（\d+\+?）|\[\d+\+?\])\s+/;
  const KEYWORD_BLOCKED_CLASS = "ff-keyword-blocked-card";
  const HIDDEN_WRAPPER_CLASS = "ff-card-hidden-wrapper";
  const TRENDING_BLOCKED_CLASS = "ff-trending-blocked-item";
  const XHS_CLEAN_SEARCH_URL = "https://www.xiaohongshu.com/browser_extension";
  const XHS_REDIRECT_GUARD_KEY = "__ff_xhs_cs_redirect_ts__";
  const XHS_REDIRECT_BYPASS_KEY = "__ff_xhs_cs_bypass__";
  const BILI_BV_SESSION_CACHE_KEY = "__ff_bili_bv_cache_v1__";
  const BILI_UP_SESSION_CACHE_KEY = "__ff_bili_up_cache_v1__";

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
  let compiledFilter = null;
  let xhsSidebarObserver = null;
  let xhsSidebarObservedNode = null;
  let xhsCleanSearchAutoFocused = false;
  let xhsCleanSearchFocusObserver = null;
  let ytAutoplayObserver = null;
  let ytAutoplayRaf = 0;
  let ytLogoObserver = null;
  let ytLogoPatched = false;
  let biliEndingObserver = null;

  /* ---- Bilibili On-Demand Metadata Cache & Polite Rate-Limited Queues ---- */
  const biliVideoCache = new Map(); // bvid -> metadata object
  const biliUpCache = new Map(); // mid -> { upName, upLevel, upFans, upSign, updatedAt }
  const inflightRequests = new Set();
  let apiCooldownUntil = 0;

  function loadBiliSessionCaches() {
    if (siteId !== "bilibili") return;
    try {
      const rawBv = sessionStorage.getItem(BILI_BV_SESSION_CACHE_KEY);
      if (rawBv) {
        const entries = JSON.parse(rawBv);
        if (Array.isArray(entries)) {
          for (const [k, v] of entries) {
            if (k && v && typeof v === "object") biliVideoCache.set(k, v);
          }
        }
      }
      const rawUp = sessionStorage.getItem(BILI_UP_SESSION_CACHE_KEY);
      if (rawUp) {
        const entries = JSON.parse(rawUp);
        if (Array.isArray(entries)) {
          for (const [k, v] of entries) {
            if (k && v && typeof v === "object") biliUpCache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }

  let persistSessionTimer = 0;
  function schedulePersistBiliSessionCaches() {
    if (siteId !== "bilibili" || persistSessionTimer) return;
    persistSessionTimer = setTimeout(() => {
      persistSessionTimer = 0;
      try {
        const bvEntries = Array.from(biliVideoCache.entries()).slice(-250);
        const upEntries = Array.from(biliUpCache.entries()).slice(-250);
        sessionStorage.setItem(BILI_BV_SESSION_CACHE_KEY, JSON.stringify(bvEntries));
        sessionStorage.setItem(BILI_UP_SESSION_CACHE_KEY, JSON.stringify(upEntries));
      } catch {
        // Ignore quota errors
      }
    }, 800);
  }

  function createPoliteQueue(concurrency, intervalMs) {
    const queue = [];
    let activeCount = 0;
    let lastStartTs = 0;

    function pump() {
      if (activeCount >= concurrency || queue.length === 0) return;
      const now = Date.now();
      if (now < apiCooldownUntil) {
        setTimeout(pump, Math.max(200, apiCooldownUntil - now));
        return;
      }
      const waitMs = Math.max(0, lastStartTs + intervalMs - now);
      if (waitMs > 0) {
        setTimeout(pump, waitMs);
        return;
      }
      const task = queue.shift();
      if (!task) return;
      activeCount += 1;
      lastStartTs = Date.now();
      Promise.resolve()
        .then(task)
        .catch(() => {})
        .finally(() => {
          activeCount -= 1;
          pump();
        });
    }

    return {
      enqueue(fn) {
        if (queue.length >= 160) return;
        queue.push(fn);
        pump();
      },
    };
  }

  const biliFastApiQueue = createPoliteQueue(2, 130);
  const biliReplyApiQueue = createPoliteQueue(1, 360);

  function getOrInitBiliMeta(bvid) {
    let rec = biliVideoCache.get(bvid);
    if (!rec) {
      if (biliVideoCache.size >= 600) {
        const oldestKey = biliVideoCache.keys().next().value;
        if (oldestKey) biliVideoCache.delete(oldestKey);
      }
      rec = {};
      biliVideoCache.set(bvid, rec);
    }
    return rec;
  }

  function requestBiliViewApi(bvid) {
    const key = `view:${bvid}`;
    const rec = getOrInitBiliMeta(bvid);
    if (rec.viewLoaded || inflightRequests.has(key)) return;
    if (rec.viewAttemptAt && Date.now() - rec.viewAttemptAt < 10000) return;
    rec.viewAttemptAt = Date.now();
    inflightRequests.add(key);

    biliFastApiQueue.enqueue(async () => {
      try {
        const resp = await fetch(
          `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
          { credentials: "omit" }
        );
        if (resp.status === 412 || resp.status === 429) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        const json = await resp.json();
        if (json?.code === -412 || json?.code === -799) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        const d = json?.data;
        if (!d) return;
        rec.viewLoaded = true;
        rec.upName = d.owner?.name || rec.upName || "";
        rec.upMid = d.owner?.mid ? String(d.owner.mid) : rec.upMid || "";
        rec.pubdate = Number(d.pubdate) || 0;
        rec.durationSec = Number(d.duration) || rec.durationSec || 0;
        rec.partition = d.tname || d.tname_v2 || "";
        const views = Number(d.stat?.view) || 0;
        const likes = Number(d.stat?.like) || 0;
        const coins = Number(d.stat?.coin) || 0;
        const favorites = Number(d.stat?.favorite) || 0;
        rec.views = views;
        rec.likes = likes;
        rec.coins = coins;
        rec.favorites = favorites;
        rec.likeRate = views > 0 ? (likes / views) * 100 : 0;
        rec.coinRate = views > 0 ? (coins / views) * 100 : 0;
        rec.favCoinRatio = coins > 0 ? favorites / coins : favorites > 0 ? Infinity : 0;
        rec.isCharging = Boolean(d.is_upower_exclusive || rec.isCharging);
        if (d.dimension?.width && d.dimension?.height) {
          rec.width = Number(d.dimension.width);
          rec.height = Number(d.dimension.height);
          rec.isPortrait = rec.width < rec.height;
        }
        schedulePersistBiliSessionCaches();
        scheduleKeywordScan();
      } catch {
        // Ignore transient network errors
      } finally {
        inflightRequests.delete(key);
      }
    });
  }

  function requestBiliTagsApi(bvid) {
    const key = `tag:${bvid}`;
    const rec = getOrInitBiliMeta(bvid);
    if (Array.isArray(rec.tags) || inflightRequests.has(key)) return;
    if (rec.tagAttemptAt && Date.now() - rec.tagAttemptAt < 10000) return;
    rec.tagAttemptAt = Date.now();
    inflightRequests.add(key);

    biliFastApiQueue.enqueue(async () => {
      try {
        const resp = await fetch(
          `https://api.bilibili.com/x/web-interface/view/detail/tag?bvid=${encodeURIComponent(bvid)}`,
          { credentials: "omit" }
        );
        if (resp.status === 412 || resp.status === 429) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        const json = await resp.json();
        if (json?.code === -412 || json?.code === -799) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        if (Array.isArray(json?.data)) {
          rec.tags = json.data
            .map((t) => (typeof t?.tag_name === "string" ? t.tag_name.trim() : ""))
            .filter(Boolean);
          schedulePersistBiliSessionCaches();
          scheduleKeywordScan();
        }
      } catch {
        // Ignore
      } finally {
        inflightRequests.delete(key);
      }
    });
  }

  function requestBiliUpCardApi(mid) {
    if (!mid) return;
    const key = `up:${mid}`;
    const cached = biliUpCache.get(mid);
    // 4-hour cache TTL just like tjxwork
    if (cached && cached.loaded && Date.now() - (cached.updatedAt || 0) < 4 * 3600 * 1000) {
      return;
    }
    if (inflightRequests.has(key)) return;
    if (cached?.attemptAt && Date.now() - cached.attemptAt < 10000) return;
    biliUpCache.set(mid, { ...(cached || {}), attemptAt: Date.now() });
    inflightRequests.add(key);

    biliFastApiQueue.enqueue(async () => {
      try {
        const resp = await fetch(
          `https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(mid)}`,
          { credentials: "omit" }
        );
        if (resp.status === 412 || resp.status === 429) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        const json = await resp.json();
        if (json?.code === -412 || json?.code === -799) {
          apiCooldownUntil = Date.now() + 15000;
          return;
        }
        const card = json?.data?.card;
        if (!card) return;
        biliUpCache.set(mid, {
          loaded: true,
          upName: card.name || "",
          upLevel: Number(card.level_info?.current_level ?? 0),
          upFans: Number(card.fans ?? 0),
          upSign: typeof card.sign === "string" ? card.sign : "",
          updatedAt: Date.now(),
        });
        schedulePersistBiliSessionCaches();
        scheduleKeywordScan();
      } catch {
        // Ignore
      } finally {
        inflightRequests.delete(key);
      }
    });
  }

  function requestBiliReplyApi(bvid) {
    const key = `reply:${bvid}`;
    const rec = getOrInitBiliMeta(bvid);
    if (rec.replyLoaded || inflightRequests.has(key)) return;
    if (rec.replyAttemptAt && Date.now() - rec.replyAttemptAt < 15000) return;
    rec.replyAttemptAt = Date.now();
    inflightRequests.add(key);

    biliReplyApiQueue.enqueue(async () => {
      try {
        const params = new URLSearchParams({
          type: "1",
          oid: bvid,
          sort: "0",
          ps: "1",
          pn: "1",
          nohot: "0",
        });
        const resp = await fetch(`https://api.bilibili.com/x/v2/reply?${params.toString()}`, {
          credentials: "omit",
        });
        if (resp.status === 412 || resp.status === 429) {
          apiCooldownUntil = Date.now() + 20000;
          return;
        }
        const json = await resp.json();
        if (json?.code === -412 || json?.code === -799) {
          apiCooldownUntil = Date.now() + 20000;
          return;
        }
        if (json?.data) {
          rec.replyLoaded = true;
          rec.filteredComments = Boolean(json.data.control?.web_selection);
          rec.topComment = json.data.upper?.top?.content?.message || "";
          schedulePersistBiliSessionCaches();
          scheduleKeywordScan();
        }
      } catch {
        // Ignore
      } finally {
        inflightRequests.delete(key);
      }
    });
  }

  /* ---- Site State & Zero-Flash Cache Management ---- */
  function extractSiteState(settings) {
    const filter = Config.normalizeFilterConfig(
      settings.filter,
      settings.keywordBlockEnabled,
      settings.keywordRules
    );
    return {
      version: Config.SCHEMA_VERSION,
      globalEnabled: Boolean(settings.globalEnabled),
      showCleanHint: Boolean(settings.showCleanHint),
      slashSearchShortcut: Boolean(settings.slashSearchShortcut),
      keywordBlockEnabled: filter.enabled,
      keywordRules: filter.titleRules,
      filter,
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
      const keysToCheck = [Config.CACHE_KEY, ...(Config.LEGACY_CACHE_KEYS || [])];
      for (const key of keysToCheck) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !parsed.site) continue;
        const filter = Config.normalizeFilterConfig(
          parsed.filter,
          parsed.keywordBlockEnabled,
          parsed.keywordRules
        );
        const defSite = Config.createDefaultSiteConfig(siteId);
        const mergedSite = {
          enabled: typeof parsed.site.enabled === "boolean" ? parsed.site.enabled : defSite.enabled,
          modules: { ...defSite.modules, ...(parsed.site.modules || {}) },
        };
        const upgraded = {
          version: Config.SCHEMA_VERSION,
          globalEnabled:
            typeof parsed.globalEnabled === "boolean" ? parsed.globalEnabled : true,
          showCleanHint: Boolean(parsed.showCleanHint),
          slashSearchShortcut:
            typeof parsed.slashSearchShortcut === "boolean" ? parsed.slashSearchShortcut : true,
          keywordBlockEnabled: filter.enabled,
          keywordRules: filter.titleRules,
          filter,
          site: mergedSite,
        };
        if (key !== Config.CACHE_KEY) {
          writeLocalCache(upgraded);
        }
        return upgraded;
      }
      return null;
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
    if (siteId === "xiaohongshu" && currentSiteState) {
      syncXiaohongshuCleanSearch(currentSiteState);
    }
  }

  function revealPage() {
    if (revealed) return;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(finishReveal);
    } else {
      finishReveal();
    }
  }

  function syncRouteAttribute(overrideUrl) {
    let pathname = location.pathname;
    let search = location.search;
    let hostname = location.hostname;
    if (overrideUrl) {
      try {
        const u = new URL(overrideUrl, location.origin);
        pathname = u.pathname;
        search = u.search;
        hostname = u.hostname;
      } catch {
        // Fallback to current location
      }
    }
    const page = Config.classifyPageRoute(siteId, pathname, search, hostname);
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

  function scheduleFrameSafe(cb) {
    if (document.hidden || typeof requestAnimationFrame !== "function") {
      return setTimeout(cb, 16);
    }
    return requestAnimationFrame(cb);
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
          placeholderRaf = scheduleFrameSafe(() => {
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

  /* ---- 3. Multi-Dimensional Deep Content & Bilibili Metadata Filter Engine ---- */
  function buildCompiledFilter(filterCfg) {
    if (!filterCfg || !filterCfg.enabled) return null;
    const titleRules = Config.compileKeywordRules(filterCfg.titleRules);
    const authorRules = Config.compileKeywordRules(filterCfg.authorRules);
    const whitelistAuthors = Config.compileKeywordRules(filterCfg.whitelistAuthors);
    const biliPartitionRules = Config.compileKeywordRules(filterCfg.biliPartitionRules);
    const biliTagRules = Config.compileKeywordRules(filterCfg.biliTagRules);
    const biliDoubleTagRules = Config.compileDoubleTagRules(filterCfg.biliDoubleTagRules);
    const biliUpSignRules = Config.compileKeywordRules(filterCfg.biliUpSignRules);
    const biliTopCommentRules = Config.compileKeywordRules(filterCfg.biliTopCommentRules);

    const hasCrossPlatformRule =
      titleRules.length > 0 ||
      authorRules.length > 0 ||
      filterCfg.minDurationSec > 0 ||
      filterCfg.maxDurationSec > 0 ||
      filterCfg.minViews > 0;

    const needsBiliViewApi =
      siteId === "bilibili" &&
      (filterCfg.biliBlockCharging ||
        filterCfg.biliBlockPortrait ||
        filterCfg.biliMaxFavCoinRatio > 0 ||
        filterCfg.biliMinLikeRate > 0 ||
        filterCfg.biliMinCoinRate > 0 ||
        biliPartitionRules.length > 0 ||
        filterCfg.minDurationSec > 0 ||
        filterCfg.maxDurationSec > 0 ||
        filterCfg.minViews > 0);

    const needsBiliTagApi =
      siteId === "bilibili" && (biliTagRules.length > 0 || biliDoubleTagRules.length > 0);

    const needsBiliUpCardApi =
      siteId === "bilibili" &&
      (filterCfg.biliMinUpLevel > 0 ||
        filterCfg.biliMinUpFans > 0 ||
        biliUpSignRules.length > 0);

    const needsBiliReplyApi =
      siteId === "bilibili" &&
      (filterCfg.biliBlockFilteredComments || biliTopCommentRules.length > 0);

    const hasAnyBiliDeepRule =
      needsBiliViewApi || needsBiliTagApi || needsBiliUpCardApi || needsBiliReplyApi;

    return {
      cfg: filterCfg,
      titleRules,
      authorRules,
      whitelistAuthors,
      biliPartitionRules,
      biliTagRules,
      biliDoubleTagRules,
      biliUpSignRules,
      biliTopCommentRules,
      needsBiliViewApi,
      needsBiliTagApi,
      needsBiliUpCardApi,
      needsBiliReplyApi,
      hasAnyCardRule: hasCrossPlatformRule || hasAnyBiliDeepRule,
    };
  }

  function matchAnyRule(compiledList, text) {
    if (!text || !compiledList || compiledList.length === 0) return null;
    for (const item of compiledList) {
      item.regex.lastIndex = 0;
      if (item.regex.test(text)) return item.raw;
    }
    return null;
  }

  function extractDomCardMetadata(card) {
    const sel = siteMeta.cardSelectors || {};
    let title = "";
    if (sel.title) {
      const titleEl = card.querySelector(sel.title);
      if (titleEl) {
        const attr = titleEl.getAttribute("title");
        title = (attr && attr.trim()) || (titleEl.textContent || "").trim();
      }
    }

    let authorName = "";
    let authorId = "";
    if (sel.author) {
      const authorEl = card.querySelector(sel.author);
      if (authorEl) {
        authorName = (authorEl.getAttribute("content") || authorEl.textContent || "").trim();
      }
    }

    let durationSec = null;
    if (sel.duration) {
      const durEl = card.querySelector(sel.duration);
      if (durEl) {
        durationSec = Config.parseDurationText(durEl.textContent || "");
      }
    }

    let metricCount = null;
    if (sel.metric) {
      const metricEls = card.querySelectorAll(sel.metric);
      if (metricEls.length > 0) {
        metricCount = Config.parseMetricCountText(metricEls[0].textContent || "");
      }
    }

    let bvid = "";
    let isCharging = false;

    if (siteId === "bilibili") {
      const links = card.querySelectorAll("a[href]");
      for (const a of links) {
        if (a.classList.contains("other-link")) continue;
        const href = a.getAttribute("href") || "";
        if (!bvid) {
          const bvMatch = /\/(BV[0-9A-Za-z]{10})/.exec(href);
          if (bvMatch) {
            bvid = bvMatch[1];
          } else {
            const avMatch = /\/av(\d+)/i.exec(href);
            if (avMatch) bvid = Config.av2bv(avMatch[1]);
          }
        }
        if (!authorId) {
          const uidMatch = /space\.bilibili\.com\/(\d+)/.exec(href);
          if (uidMatch) {
            authorId = uidMatch[1];
            if (!authorName) {
              authorName = (a.textContent || "").trim();
            }
          }
        }
      }
      if (
        card.querySelector(".bili-video-card__info--charge") ||
        (card.querySelector(".bili-video-card__info--icon-text")?.textContent || "").includes("充电专属")
      ) {
        isCharging = true;
      }
    } else if (siteId === "youtube") {
      const chLink = card.querySelector("a[href^='/@'], a[href^='/channel/']");
      if (chLink) {
        const href = chLink.getAttribute("href") || "";
        authorId = href.replace(/^\//, "").split(/[/?#]/)[0];
      }
    } else if (siteId === "zhihu") {
      const zopRaw = card.getAttribute("data-zop");
      if (zopRaw) {
        try {
          const zop = JSON.parse(zopRaw);
          if (!title && zop?.title) title = String(zop.title);
          if (!authorName && zop?.authorName) authorName = String(zop.authorName);
        } catch {
          // Ignore malformed data-zop
        }
      }
    } else if (siteId === "xiaohongshu") {
      const userLink = card.querySelector("a[href*='/user/profile/']");
      if (userLink) {
        const m = /\/user\/profile\/([^/?#]+)/.exec(userLink.getAttribute("href") || "");
        if (m) authorId = m[1];
      }
    } else if (siteId === "twitter") {
      const handleLink = card.querySelector("[data-testid='User-Name'] a[href^='/']");
      if (handleLink) {
        const h = (handleLink.getAttribute("href") || "").replace(/^\//, "").split(/[/?#]/)[0];
        if (h) authorId = `@${h}`;
      }
    }

    return { title, authorName, authorId, durationSec, metricCount, bvid, isCharging };
  }

  function isWhitelistedCreator(cf, authorName, authorId) {
    if (!cf.whitelistAuthors || cf.whitelistAuthors.length === 0) return false;
    if (authorName && matchAnyRule(cf.whitelistAuthors, authorName)) return true;
    if (authorId) {
      if (matchAnyRule(cf.whitelistAuthors, authorId)) return true;
      const bareId = authorId.replace(/^@/, "");
      if (bareId && matchAnyRule(cf.whitelistAuthors, bareId)) return true;
    }
    return false;
  }

  function matchAuthorRules(cf, authorName, authorId) {
    if (!cf.authorRules || cf.authorRules.length === 0) return null;
    if (authorName) {
      const hit = matchAnyRule(cf.authorRules, authorName);
      if (hit) return authorName;
    }
    if (authorId) {
      if (matchAnyRule(cf.authorRules, authorId)) return authorId;
      const bareId = authorId.replace(/^@/, "");
      if (bareId && matchAnyRule(cf.authorRules, bareId)) return authorId;
    }
    return null;
  }

  function evaluateCardDecision(card, cf) {
    const dom = extractDomCardMetadata(card);
    const bvid = dom.bvid;
    const biliMeta = siteId === "bilibili" && bvid ? biliVideoCache.get(bvid) : null;

    const effAuthorName = biliMeta?.upName || dom.authorName;
    const effAuthorId = biliMeta?.upMid || dom.authorId;

    // 1. Whitelist check (highest priority immunity, just like tjxwork)
    if (isWhitelistedCreator(cf, effAuthorName, effAuthorId)) {
      return null;
    }

    // 2. Synchronous DOM & cached metadata checks
    if (dom.title && cf.titleRules.length > 0) {
      const hitRule = matchAnyRule(cf.titleRules, dom.title);
      if (hitRule) {
        // If whitelist exists on Bilibili and author isn't resolved yet, fetch view API to verify whitelist
        if (siteId === "bilibili" && bvid && cf.whitelistAuthors.length > 0 && !effAuthorName && !effAuthorId) {
          requestBiliViewApi(bvid);
        }
        return { type: "标题屏蔽", detail: hitRule };
      }
    }

    const authorHit = matchAuthorRules(cf, effAuthorName, effAuthorId);
    if (authorHit) {
      return { type: "UP主/作者屏蔽", detail: authorHit };
    }
    if (
      siteId === "bilibili" &&
      bvid &&
      cf.authorRules.length > 0 &&
      !effAuthorName &&
      !effAuthorId
    ) {
      requestBiliViewApi(bvid);
    }

    const effCharging = Boolean(dom.isCharging || biliMeta?.isCharging);
    if (siteId === "bilibili" && cf.cfg.biliBlockCharging && effCharging) {
      return { type: "充电专属", detail: effAuthorName || bvid };
    }

    const effDuration =
      typeof dom.durationSec === "number"
        ? dom.durationSec
        : typeof biliMeta?.durationSec === "number" && biliMeta.durationSec > 0
          ? biliMeta.durationSec
          : null;

    if (cf.cfg.minDurationSec > 0 && effDuration !== null && effDuration < cf.cfg.minDurationSec) {
      return { type: "短时长屏蔽", detail: `${effDuration}秒` };
    }
    if (cf.cfg.maxDurationSec > 0 && effDuration !== null && effDuration > cf.cfg.maxDurationSec) {
      return { type: "超长时长屏蔽", detail: `${effDuration}秒` };
    }

    const effMetric =
      typeof biliMeta?.views === "number"
        ? biliMeta.views
        : typeof dom.metricCount === "number"
          ? dom.metricCount
          : null;

    if (cf.cfg.minViews > 0 && effMetric !== null && effMetric < cf.cfg.minViews) {
      return {
        type: siteId === "xiaohongshu" ? "低赞屏蔽" : "低播放屏蔽",
        detail: `${effMetric}`,
      };
    }

    // 3. Bilibili deep metadata & strictly on-demand API checks
    if (siteId === "bilibili" && bvid) {
      const needViewForMissingDom =
        ((cf.cfg.minDurationSec > 0 || cf.cfg.maxDurationSec > 0) && effDuration === null) ||
        (cf.cfg.minViews > 0 && effMetric === null) ||
        (cf.needsBiliUpCardApi && !effAuthorId);

      const needViewDirect =
        (cf.cfg.biliBlockCharging && !dom.isCharging) ||
        cf.cfg.biliBlockPortrait ||
        cf.cfg.biliMaxFavCoinRatio > 0 ||
        cf.cfg.biliMinLikeRate > 0 ||
        cf.cfg.biliMinCoinRate > 0 ||
        cf.biliPartitionRules.length > 0;

      if ((needViewDirect || needViewForMissingDom) && !biliMeta?.viewLoaded) {
        requestBiliViewApi(bvid);
      }

      if (biliMeta?.viewLoaded) {
        if (cf.cfg.biliBlockPortrait && biliMeta.isPortrait) {
          return { type: "竖屏视频", detail: `${biliMeta.width}×${biliMeta.height}` };
        }
        if (cf.biliPartitionRules.length > 0 && biliMeta.partition) {
          const partHit = matchAnyRule(cf.biliPartitionRules, biliMeta.partition);
          if (partHit) {
            return { type: "分区屏蔽", detail: biliMeta.partition };
          }
        }
        // New-video protection from tjxwork v1.3.0: views >= 5000, favorites >= 50, age >= 2h
        if (cf.cfg.biliMaxFavCoinRatio > 0) {
          const nowSec = Math.floor(Date.now() / 1000);
          if (
            biliMeta.views >= 5000 &&
            biliMeta.favorites >= 50 &&
            biliMeta.pubdate > 0 &&
            nowSec - biliMeta.pubdate >= 7200 &&
            biliMeta.favCoinRatio > cf.cfg.biliMaxFavCoinRatio
          ) {
            const ratioStr = Number.isFinite(biliMeta.favCoinRatio)
              ? biliMeta.favCoinRatio.toFixed(1)
              : "∞";
            return { type: "高收藏投币比", detail: ratioStr };
          }
        }
        if (cf.cfg.biliMinLikeRate > 0 && biliMeta.views > 0 && biliMeta.likeRate < cf.cfg.biliMinLikeRate) {
          return { type: "低点赞率", detail: `${biliMeta.likeRate.toFixed(2)}%` };
        }
        if (cf.cfg.biliMinCoinRate > 0 && biliMeta.views > 0 && biliMeta.coinRate < cf.cfg.biliMinCoinRate) {
          return { type: "低投币率", detail: `${biliMeta.coinRate.toFixed(2)}%` };
        }
      }

      // Tags & Double-Tags (anti-fanwar A|B pairs)
      if (cf.needsBiliTagApi) {
        if (!Array.isArray(biliMeta?.tags)) {
          requestBiliTagsApi(bvid);
        } else {
          if (cf.biliTagRules.length > 0) {
            for (const tag of biliMeta.tags) {
              if (matchAnyRule(cf.biliTagRules, tag)) {
                return { type: "标签屏蔽", detail: tag };
              }
            }
          }
          if (cf.biliDoubleTagRules.length > 0) {
            for (const pair of cf.biliDoubleTagRules) {
              const hitLeft = biliMeta.tags.find((t) => {
                pair.leftRegex.lastIndex = 0;
                return pair.leftRegex.test(t);
              });
              if (!hitLeft) continue;
              const hitRight = biliMeta.tags.find((t) => {
                pair.rightRegex.lastIndex = 0;
                return pair.rightRegex.test(t);
              });
              if (hitRight) {
                return { type: "双重标签屏蔽", detail: `${hitLeft} + ${hitRight}` };
              }
            }
          }
        }
      }

      // UP Card (Level, Fans, Bio Sign)
      if (cf.needsBiliUpCardApi && effAuthorId) {
        const upInfo = biliUpCache.get(effAuthorId);
        if (!upInfo?.loaded) {
          requestBiliUpCardApi(effAuthorId);
        } else {
          if (isWhitelistedCreator(cf, upInfo.upName, effAuthorId)) {
            return null;
          }
          if (cf.cfg.biliMinUpLevel > 0 && upInfo.upLevel < cf.cfg.biliMinUpLevel) {
            return { type: "低等级UP主", detail: `Lv.${upInfo.upLevel}` };
          }
          if (cf.cfg.biliMinUpFans > 0 && upInfo.upFans < cf.cfg.biliMinUpFans) {
            return { type: "低粉UP主", detail: `${upInfo.upFans}粉` };
          }
          if (cf.biliUpSignRules.length > 0 && upInfo.upSign) {
            const signHit = matchAnyRule(cf.biliUpSignRules, upInfo.upSign);
            if (signHit) {
              return { type: "UP简介屏蔽", detail: signHit };
            }
          }
        }
      }

      // Reply API (Selected comments & Pinned top comment)
      if (cf.needsBiliReplyApi) {
        if (!biliMeta?.replyLoaded) {
          requestBiliReplyApi(bvid);
        } else {
          if (cf.cfg.biliBlockFilteredComments && biliMeta.filteredComments) {
            return { type: "精选评论视频", detail: effAuthorName || bvid };
          }
          if (cf.biliTopCommentRules.length > 0 && biliMeta.topComment) {
            const topHit = matchAnyRule(cf.biliTopCommentRules, biliMeta.topComment);
            if (topHit) {
              return { type: "置顶评论屏蔽", detail: topHit };
            }
          }
        }
      }
    }

    return null;
  }

  function formatBlockLabel(decision, overlayOnlyShowType) {
    if (overlayOnlyShowType) {
      return `已按${decision.type.replace(/屏蔽$/, "")}屏蔽`;
    }
    if (!decision.detail) return decision.type;
    const shortDetail =
      decision.detail.length > 24 ? `${decision.detail.slice(0, 22)}…` : decision.detail;
    return `${decision.type}: ${shortDetail}`;
  }

  function resolveOuterHideWrapper(card) {
    if (siteId === "bilibili") {
      if (location.hostname === "search.bilibili.com" || root.dataset.ffPage === "search") {
        const searchCol = card.closest(".col_3, .video-list-item, .bili-video-card__wrap");
        if (searchCol && searchCol !== card) return searchCol;
        if (
          card.parentElement &&
          !card.parentElement.classList.contains("video-list") &&
          card.parentElement.tagName !== "BODY" &&
          card.parentElement.children.length === 1
        ) {
          return card.parentElement;
        }
      }
      const feedWrap = card.closest("div.feed-card, div.bili-feed-card");
      if (feedWrap && feedWrap !== card) return feedWrap;
    }
    return null;
  }

  function applyCardBlockedMark(card, label) {
    card.classList.add(KEYWORD_BLOCKED_CLASS);
    card.setAttribute("data-ff-kw-label", label);

    if (
      siteId === "xiaohongshu" &&
      (card.closest(".feeds-container, #exploreFeeds") ||
        card.style.position === "absolute" ||
        card.style.transform)
    ) {
      card.setAttribute("data-ff-masonry-card", "true");
    }

    const outer = resolveOuterHideWrapper(card);
    if (outer) {
      card.setAttribute("data-ff-has-outer-wrapper", "true");
      outer.classList.add(HIDDEN_WRAPPER_CLASS);
    } else {
      card.removeAttribute("data-ff-has-outer-wrapper");
    }
  }

  function unmarkCardBlocked(card) {
    if (card.classList.contains(KEYWORD_BLOCKED_CLASS)) {
      card.classList.remove(KEYWORD_BLOCKED_CLASS);
      card.removeAttribute("data-ff-kw-label");
      card.removeAttribute("data-ff-has-outer-wrapper");
    }
    const outer = resolveOuterHideWrapper(card);
    if (outer) outer.classList.remove(HIDDEN_WRAPPER_CLASS);
  }

  function clearKeywordBlockedCards() {
    document.querySelectorAll(`.${KEYWORD_BLOCKED_CLASS}`).forEach((card) => {
      card.classList.remove(KEYWORD_BLOCKED_CLASS);
      card.removeAttribute("data-ff-kw-label");
      card.removeAttribute("data-ff-has-outer-wrapper");
    });
    document.querySelectorAll(`.${HIDDEN_WRAPPER_CLASS}`).forEach((el) => {
      el.classList.remove(HIDDEN_WRAPPER_CLASS);
    });
    document.querySelectorAll(`.${TRENDING_BLOCKED_CLASS}`).forEach((el) => {
      el.classList.remove(TRENDING_BLOCKED_CLASS);
      el.removeAttribute("data-ff-kw-label");
    });
  }

  function runTrendingItemsScan(cf) {
    const trendingSel = TRENDING_ITEM_SELECTORS[siteId];
    if (!trendingSel || !cf.cfg.filterTrendingItems || cf.titleRules.length === 0) {
      document.querySelectorAll(`.${TRENDING_BLOCKED_CLASS}`).forEach((el) => {
        el.classList.remove(TRENDING_BLOCKED_CLASS);
        el.removeAttribute("data-ff-kw-label");
      });
      return;
    }
    const items = document.querySelectorAll(trendingSel);
    items.forEach((el) => {
      const text = (el.textContent || "").trim();
      const hit = text ? matchAnyRule(cf.titleRules, text) : null;
      if (hit) {
        el.classList.add(TRENDING_BLOCKED_CLASS);
        el.setAttribute(
          "data-ff-kw-label",
          cf.cfg.overlayOnlyShowType ? "已屏蔽热搜" : `热搜屏蔽: ${hit}`
        );
      } else if (el.classList.contains(TRENDING_BLOCKED_CLASS)) {
        el.classList.remove(TRENDING_BLOCKED_CLASS);
        el.removeAttribute("data-ff-kw-label");
      }
    });
  }

  function runKeywordBlockingScan() {
    if (
      !siteMeta.cardSelectors?.item ||
      !isExtensionActiveForSite(currentSiteState) ||
      !compiledFilter ||
      !compiledFilter.hasAnyCardRule
    ) {
      clearKeywordBlockedCards();
      return;
    }

    runTrendingItemsScan(compiledFilter);

    // Safe-route guard: skip personal favourites, watch history, space, bookmarks
    if (
      compiledFilter.cfg.skipUserLibraryPages &&
      Config.isLibrarySafeRoute(siteId, location.pathname, location.search, location.hostname)
    ) {
      document.querySelectorAll(`.${KEYWORD_BLOCKED_CLASS}`).forEach(unmarkCardBlocked);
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
      // Skip pure Bilibili ad cards just like tjxwork
      if (siteId === "bilibili" && card.classList.value === "bili-video-card is-rcmd") {
        continue;
      }
      const decision = evaluateCardDecision(card, compiledFilter);
      if (decision) {
        applyCardBlockedMark(
          card,
          formatBlockLabel(decision, compiledFilter.cfg.overlayOnlyShowType)
        );
      } else if (card.classList.contains(KEYWORD_BLOCKED_CLASS)) {
        unmarkCardBlocked(card);
      }
    }
  }

  function scheduleKeywordScan() {
    if (keywordRaf) return;
    keywordRaf = scheduleFrameSafe(() => {
      keywordRaf = 0;
      runKeywordBlockingScan();
    });
  }

  function syncKeywordBlocking(siteState) {
    const filterCfg = siteState.filter || Config.createDefaultFilterConfig();
    const active = isExtensionActiveForSite(siteState) && Boolean(filterCfg.enabled);

    root.setAttribute("data-ff-block-mode", filterCfg.displayMode === "hide" ? "hide" : "overlay");
    if (siteId === "bilibili") {
      if (
        isExtensionActiveForSite(siteState) &&
        (filterCfg.biliHideNonVideo || siteState.site?.modules?.ads_promo === true)
      ) {
        root.setAttribute("data-ff-bili-nonvideo", "true");
      } else {
        root.removeAttribute("data-ff-bili-nonvideo");
      }
    }

    compiledFilter = active ? buildCompiledFilter(filterCfg) : null;

    if (!active || !compiledFilter || !compiledFilter.hasAnyCardRule) {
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

  /* ---- 4. Xiaohongshu sidebar semantic tagger (synchronous 0ms, zero flash) ---- */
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
      iconHref.includes("#aichat") ||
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
      if (tag && el.getAttribute("data-ff-xhs-nav") !== tag) {
        el.setAttribute("data-ff-xhs-nav", tag);
      }
    });

    const moreBlock = sideBar.querySelector("#explore-guide-menu, .information-container");
    if (moreBlock && moreBlock.getAttribute("data-ff-xhs-nav") !== "more") {
      moreBlock.setAttribute("data-ff-xhs-nav", "more");
    }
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
    // Run synchronously inside MutationObserver so newly hydrated <li> items never flash for 1 frame
    xhsSidebarObserver = new MutationObserver(() => {
      tagXiaohongshuSidebar();
      if (xhsSidebarObservedNode === root && document.querySelector(".side-bar")) {
        syncXiaohongshuSidebar(currentSiteState);
      }
    });
    xhsSidebarObserver.observe(target, { childList: true, subtree: true });
  }

  function shouldRedirectXhsHomeUrl(urlObj) {
    if (siteId !== "xiaohongshu") return false;
    if (!isModuleActive(currentSiteState, "clean_search_home")) return false;
    const p = (urlObj.pathname || "/").toLowerCase();
    const isHomePath = p === "/" || p === "/explore" || p === "/explore/";
    if (!isHomePath) return false;
    const params = new URLSearchParams(urlObj.search);
    if (params.get("source") === "xhs_extension") return false;
    try {
      if (sessionStorage.getItem(XHS_REDIRECT_BYPASS_KEY) === "1") return false;
    } catch {
      // Ignore
    }
    return true;
  }

  function performCloakedRedirect(targetUrl) {
    root.setAttribute("data-ff-redirecting", "true");
    location.replace(targetUrl);
  }

  function syncXiaohongshuCleanSearch(siteState) {
    if (siteId !== "xiaohongshu") return;
    const active = isModuleActive(siteState, "clean_search_home");
    if (!active) {
      root.removeAttribute("data-ff-redirecting");
      return;
    }

    const path = (location.pathname || "/").toLowerCase();
    const isHomePath = path === "/" || path === "/explore" || path === "/explore/";

    if (isHomePath) {
      const params = new URLSearchParams(location.search);
      if (params.get("source") === "xhs_extension") {
        root.removeAttribute("data-ff-redirecting");
        return;
      }
      try {
        if (sessionStorage.getItem(XHS_REDIRECT_BYPASS_KEY) === "1") {
          root.removeAttribute("data-ff-redirecting");
          return;
        }
        const lastTs = Number(sessionStorage.getItem(XHS_REDIRECT_GUARD_KEY) || "0");
        if (lastTs > 0 && Date.now() - lastTs < 3000) {
          sessionStorage.setItem(XHS_REDIRECT_BYPASS_KEY, "1");
          root.removeAttribute("data-ff-redirecting");
          return;
        }
        sessionStorage.setItem(XHS_REDIRECT_GUARD_KEY, String(Date.now()));
      } catch {
        // Ignore sessionStorage restrictions
      }
      performCloakedRedirect(XHS_CLEAN_SEARCH_URL);
      return;
    }

    root.removeAttribute("data-ff-redirecting");
    if (path.startsWith("/browser_extension")) {
      try {
        sessionStorage.removeItem(XHS_REDIRECT_GUARD_KEY);
      } catch {
        // Ignore
      }
      const tryFocus = () => {
        if (xhsCleanSearchAutoFocused) return true;
        if (root.hasAttribute("data-ff-preparing")) return false;
        const input = document.querySelector("input.xhs-be-search-input");
        if (input instanceof HTMLInputElement && getComputedStyle(input).visibility !== "hidden") {
          if (!document.activeElement || document.activeElement === document.body) {
            input.focus({ preventScroll: true });
          }
          if (document.activeElement === input) {
            xhsCleanSearchAutoFocused = true;
            if (xhsCleanSearchFocusObserver) {
              xhsCleanSearchFocusObserver.disconnect();
              xhsCleanSearchFocusObserver = null;
            }
            return true;
          }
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
        performCloakedRedirect("https://www.youtube.com/feed/subscriptions");
        return;
      }
      root.removeAttribute("data-ff-redirecting");
      patchYouTubeLogo(true);
      if (!ytLogoObserver) {
        const logo = document.querySelector("a#logo");
        if (logo) {
          ytLogoObserver = new MutationObserver(() => patchYouTubeLogo(true));
          ytLogoObserver.observe(logo, { attributes: true, attributeFilter: ["href"] });
        }
      }
    } else {
      root.removeAttribute("data-ff-redirecting");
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
      const merged = await Config.readSettingsFastForContent();
      const nextState = extractSiteState(merged);
      writeLocalCache(nextState);
      applySiteState(nextState);
    } catch {
      // Ignore transient storage errors
    } finally {
      if (!root.hasAttribute("data-ff-redirecting")) {
        revealPage();
      }
    }
  }

  // ---- Immediate synchronous initialization at document_start (0ms, zero flash) ----
  loadBiliSessionCaches();
  syncRouteAttribute();
  const cachedState = readLocalCache();
  if (cachedState) {
    applySiteState(cachedState);
  } else {
    // Optimistically apply defaults BEFORE first paint while holding pre-paint gate for fast storage read
    root.setAttribute("data-ff-preparing", "true");
    applySiteState(extractSiteState(Config.DEFAULT_SETTINGS));
    failSafeTimer = setTimeout(finishReveal, 320);
  }

  // ---- Fast authoritative sync from chrome.storage.local (~3ms) ----
  syncFromAuthoritativeStorage();

  // ---- Handle BFCache back/forward restore WITHOUT full-page blink ----
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    root.removeAttribute("data-ff-redirecting");
    const latestCached = readLocalCache();
    if (latestCached) {
      applySiteState(latestCached);
    }
    syncFromAuthoritativeStorage();
  });

  // ---- Live reactivity on storage change & direct popup/settings messages ----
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
    if (message?.type === "FF_TOGGLE_PEEK_BLOCKED") {
      const nextPeek =
        typeof message.peek === "boolean"
          ? message.peek
          : root.getAttribute("data-ff-peek-blocked") !== "true";
      if (nextPeek) {
        root.setAttribute("data-ff-peek-blocked", "true");
      } else {
        root.removeAttribute("data-ff-peek-blocked");
      }
      sendResponse({ ok: true, peek: nextPeek });
      return true;
    }
    if (message?.type === "FF_GET_PEEK_STATE") {
      sendResponse({
        ok: true,
        peek: root.getAttribute("data-ff-peek-blocked") === "true",
        blockedCount: document.querySelectorAll(`.${KEYWORD_BLOCKED_CLASS}`).length,
      });
      return true;
    }
    return false;
  });

  // ---- Synchronous SPA route interception (0ms pre-paint route update & redirect) ----
  if (
    typeof window.navigation !== "undefined" &&
    typeof window.navigation.addEventListener === "function"
  ) {
    window.navigation.addEventListener("navigate", (event) => {
      const destUrlStr = event?.destination?.url;
      if (!destUrlStr) return;
      try {
        const destUrl = new URL(destUrlStr, location.origin);
        if (destUrl.origin !== location.origin) return;
        if (shouldRedirectXhsHomeUrl(destUrl)) {
          performCloakedRedirect(XHS_CLEAN_SEARCH_URL);
          return;
        }
        if (
          siteId === "youtube" &&
          isModuleActive(currentSiteState, "redirect_home") &&
          isModuleActive(currentSiteState, "home_feed") &&
          (destUrl.pathname === "/" || destUrl.pathname === "")
        ) {
          performCloakedRedirect("https://www.youtube.com/feed/subscriptions");
          return;
        }
        // Pre-apply target route attribute before SPA framework renders the new view
        syncRouteAttribute(destUrlStr);
      } catch {
        // Ignore invalid destination URL
      }
    });
    window.navigation.addEventListener("currententrychange", handleRouteChange);
  }
  window.addEventListener("popstate", handleRouteChange);
  window.addEventListener("hashchange", handleRouteChange);
  window.addEventListener("yt-navigate-finish", handleRouteChange);
  window.addEventListener("yt-page-data-updated", handleRouteChange);

  setInterval(() => {
    if (location.href !== lastHref) {
      handleRouteChange();
    }
  }, 250);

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
