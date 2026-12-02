(() => {
  "use strict";

  const STORAGE_KEY = "ff_settings";
  const CACHE_KEY = "__ff_site_cache_v3__";
  const SCHEMA_VERSION = 4;

  const SITE_ORDER = ["bilibili", "youtube", "zhihu", "xiaohongshu", "twitter"];

  const SITES = {
    bilibili: {
      id: "bilibili",
      name: "Bilibili",
      shortName: "B站",
      domainsLabel: "bilibili.com",
      accentColor: "#FB7299",
      searchSelectors: [
        "input.nav-search-input",
        ".nav-search-input",
        ".nav-search-keyword",
        "input.search-input-el",
        "input.nav-search-content",
        "input.nav-header-search-bar",
        "input#keyword-search",
        "#nav-searchform input",
      ],
      cardSelectors: {
        item: ".bili-feed-card, .bili-video-card",
        title: ".bili-video-card__info--tit, h3[title], a[title]",
      },
      groups: [
        { key: "core", title: "内容与推荐屏蔽", collapsible: false },
        { key: "right_nav", title: "顶栏右侧导航入口", collapsible: true },
      ],
      modules: [
        {
          key: "home_feed",
          group: "core",
          title: "首页推荐流与分区栏",
          desc: "隐藏 B 站首页推荐视频瀑布流、分区导航与底栏",
          defaultEnabled: true,
        },
        {
          key: "video_recom",
          group: "core",
          title: "播放页推荐与片尾连播",
          desc: "隐藏右侧推荐与片尾墙（自动保留「取消连播」倒计时按钮）",
          defaultEnabled: true,
        },
        {
          key: "comments",
          group: "core",
          title: "评论区",
          desc: "隐藏视频与动态页面下方的评论区内容",
          defaultEnabled: false,
        },
        {
          key: "search_recom",
          group: "core",
          title: "热搜榜单与搜索词提示",
          desc: "隐藏搜索下拉热搜榜、话题榜并清空搜索框默认诱导词",
          defaultEnabled: true,
        },
        {
          key: "nav_distractions",
          group: "core",
          title: "顶栏左侧娱乐入口与动态红点",
          desc: "保留占位隐藏番剧/直播/游戏入口、首页下拉菜单及动态红点",
          defaultEnabled: true,
        },
        {
          key: "ads_promo",
          group: "core",
          title: "推广卡片与游戏广告",
          desc: "隐藏推广横幅与游戏广告（信息流广告卡保留网格占位防错位）",
          defaultEnabled: true,
        },
        {
          key: "nav_membership",
          group: "right_nav",
          title: "大会员入口",
          desc: "隐藏顶栏右侧「大会员」按钮（兼容新旧顶栏）",
          defaultEnabled: true,
        },
        {
          key: "nav_messages",
          group: "right_nav",
          title: "消息入口",
          desc: "隐藏顶栏右侧「消息」按钮",
          defaultEnabled: false,
        },
        {
          key: "nav_dongtai",
          group: "right_nav",
          title: "动态入口",
          desc: "隐藏顶栏右侧「动态」按钮",
          defaultEnabled: false,
        },
        {
          key: "nav_favourites",
          group: "right_nav",
          title: "收藏入口",
          desc: "隐藏顶栏右侧「收藏」按钮",
          defaultEnabled: false,
        },
        {
          key: "nav_history",
          group: "right_nav",
          title: "历史入口",
          desc: "隐藏顶栏右侧「历史」按钮",
          defaultEnabled: false,
        },
        {
          key: "nav_tougao",
          group: "right_nav",
          title: "创作中心与投稿",
          desc: "隐藏顶栏右侧「创作中心」及「投稿」按钮",
          defaultEnabled: false,
        },
      ],
    },
    youtube: {
      id: "youtube",
      name: "YouTube",
      shortName: "YouTube",
      domainsLabel: "youtube.com",
      accentColor: "#FF0033",
      searchSelectors: [
        "yt-searchbox input.ytSearchboxComponentInput",
        "input#search",
        "input[name='search_query']",
      ],
      cardSelectors: {
        item: "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer",
        title: "#video-title, a#video-title-link, span#video-title",
      },
      groups: [
        { key: "core", title: "信息流与播放干扰", collapsible: false },
        { key: "controls", title: "进阶专注与导航控制", collapsible: true },
      ],
      modules: [
        {
          key: "home_feed",
          group: "core",
          title: "首页推荐视频流",
          desc: "隐藏 YouTube 主页算法推荐网格与加载骨架屏（兼容新旧布局）",
          defaultEnabled: true,
        },
        {
          key: "video_sidebar",
          group: "core",
          title: "播放页右侧推荐栏",
          desc: "隐藏播放页右侧“接下来播放”与相关推荐视频列表",
          defaultEnabled: true,
        },
        {
          key: "shorts",
          group: "core",
          title: "Shorts 短视频全站屏蔽",
          desc: "隐藏首页/搜索/通知/侧边栏中的 Shorts 入口、货架与视频",
          defaultEnabled: true,
        },
        {
          key: "endscreen_cards",
          group: "core",
          title: "片尾推荐墙与悬浮卡片",
          desc: "隐藏视频结尾推荐网格、信息卡片与暂停推荐浮层",
          defaultEnabled: true,
        },
        {
          key: "comments",
          group: "core",
          title: "评论区与直播聊天室",
          desc: "隐藏视频下方评论区以及直播右侧实时聊天面板",
          defaultEnabled: false,
        },
        {
          key: "explore_trending",
          group: "core",
          title: "探索/时下流行与搜索推荐块",
          desc: "隐藏 Explore/Trending 入口与搜索结果穿插推荐货架",
          defaultEnabled: true,
        },
        {
          key: "disable_autoplay",
          group: "controls",
          title: "自动关闭连续播放（Autoplay）",
          desc: "自动切换播放器连播按钮为关闭并隐藏连播倒计时",
          defaultEnabled: true,
        },
        {
          key: "mix_promos",
          group: "controls",
          title: "合辑 Mix、商品与弹窗推广",
          desc: "隐藏自动生成的 Mix 歌单、周边货架及官方推广横幅",
          defaultEnabled: true,
        },
        {
          key: "notifications",
          group: "controls",
          title: "通知铃铛与标题未读数",
          desc: "隐藏顶栏通知图标并移除浏览器标签页标题中的 (3) 未读计数",
          defaultEnabled: false,
        },
        {
          key: "redirect_home",
          group: "controls",
          title: "首页自动跳转至订阅页",
          desc: "访问 YouTube 首页或点击 Logo 时直接跳转至 /feed/subscriptions",
          defaultEnabled: false,
        },
      ],
    },
    zhihu: {
      id: "zhihu",
      name: "知乎",
      shortName: "知乎",
      domainsLabel: "zhihu.com",
      accentColor: "#0066FF",
      searchSelectors: [
        ".SearchBar-input input",
        "input[role='combobox'][aria-label*='搜索']",
        "form.SearchBar-tool input",
      ],
      cardSelectors: {
        item: ".Card.TopstoryItem, .SearchResult-Card, .List-item",
        title: ".ContentItem-title, h2.ContentItem-title a",
      },
      groups: [
        { key: "core", title: "信息流与干扰屏蔽", collapsible: false },
        { key: "header_nav", title: "顶栏导航与通知控制", collapsible: true },
      ],
      modules: [
        {
          key: "home_feed",
          group: "core",
          title: "首页推荐与关注信息流",
          desc: "隐藏知乎首页推荐流与瀑布流卡片（不影响搜索与问答页）",
          defaultEnabled: true,
        },
        {
          key: "hot_list",
          group: "core",
          title: "知乎热榜入口与榜单",
          desc: "隐藏顶部与首页“热榜”标签页、热榜列表及搜索页热榜侧栏",
          defaultEnabled: true,
        },
        {
          key: "right_sidebar",
          group: "core",
          title: "右侧边栏与杂项卡片",
          desc: "隐藏首页与问题页右侧边栏并使主栏居中显示",
          defaultEnabled: true,
        },
        {
          key: "search_discover",
          group: "core",
          title: "搜索发现与热搜诱导词",
          desc: "隐藏搜索框下拉热搜发现并清空输入框默认热词占位",
          defaultEnabled: true,
        },
        {
          key: "related_recommends",
          group: "core",
          title: "问答与文章底部相关推荐",
          desc: "隐藏回答页与专栏页下方的“相关推荐”阅读卡片",
          defaultEnabled: true,
        },
        {
          key: "ads_video",
          group: "core",
          title: "信息流广告与视频专区",
          desc: "隐藏首页推广广告卡片与导航栏视频流入口",
          defaultEnabled: true,
        },
        {
          key: "nav_zhida",
          group: "header_nav",
          title: "顶栏「知乎直答」入口",
          desc: "隐藏导航栏中的知乎直答 AI 入口",
          defaultEnabled: false,
        },
        {
          key: "nav_vip_explore",
          group: "header_nav",
          title: "顶栏「知学堂 / 会员 / 发现」",
          desc: "隐藏导航栏中的知学堂、盐选会员与等你来答/发现入口",
          defaultEnabled: false,
        },
        {
          key: "notification_badge",
          group: "header_nav",
          title: "通知红点与标题未读数",
          desc: "隐藏右上角消息红点并移除标签页标题未读计数",
          defaultEnabled: false,
        },
      ],
    },
    xiaohongshu: {
      id: "xiaohongshu",
      name: "小红书",
      shortName: "小红书",
      domainsLabel: "xiaohongshu.com",
      accentColor: "#FF2442",
      searchSelectors: [
        "input.xhs-be-search-input",
        "textarea#search-input",
        "textarea[name='aiSearchTextarea']",
        ".wendian-wrapper textarea",
        ".textarea-wrapper textarea",
        "input#search-input",
        "input.search-input",
        ".input-box input",
      ],
      cardSelectors: {
        item: "section.note-item, section.live-item",
        title: ".title span, a.title, .footer .title, .live-title",
      },
      groups: [
        { key: "core", title: "信息流与搜索净化", collapsible: false },
        { key: "sidebar", title: "左侧边栏入口（按需屏蔽）", collapsible: true },
      ],
      modules: [
        {
          key: "clean_search_home",
          group: "core",
          title: "清爽搜索首页（官方极简搜索页）",
          desc: "打开小红书首页自动跳转官方极简搜索页并隐藏热搜榜（点左上角 Logo 可回原首页）",
          defaultEnabled: true,
        },
        {
          key: "home_feed",
          group: "core",
          title: "首页发现与推荐瀑布流",
          desc: "隐藏发现页瀑布流与频道栏（保留搜索结果与个人主页）",
          defaultEnabled: true,
        },
        {
          key: "live_feed",
          group: "core",
          title: "直播频道与直播内容流",
          desc: "屏蔽 /livelist 直播广场、频道栏与信息流/热搜中的直播卡片",
          defaultEnabled: true,
        },
        {
          key: "search_suggest",
          group: "core",
          title: "猜你想搜、热搜与引导词",
          desc: "屏蔽 AI/传统搜索框引导词、「猜你想搜」、热搜榜及搜索页热搜卡",
          defaultEnabled: true,
        },
        {
          key: "comments",
          group: "core",
          title: "笔记详情评论区",
          desc: "隐藏笔记弹窗与详情页右侧评论列表",
          defaultEnabled: false,
        },
        {
          key: "notification_badge",
          group: "core",
          title: "通知与消息未读红点",
          desc: "隐藏侧边栏未读数字红点并清理标签页标题未读计数",
          defaultEnabled: true,
        },
        {
          key: "promos_floating",
          group: "core",
          title: "App 下载横幅与悬浮杂项",
          desc: "隐藏网页端 App 下载引导条、悬浮按钮组与冗余备案栏",
          defaultEnabled: true,
        },
        {
          key: "side_diandian",
          group: "sidebar",
          title: "点点 AI（侧边栏 + 问点点）",
          desc: "隐藏左侧「点点 ai」导航入口与搜索框内「问点点 ai」按钮",
          defaultEnabled: true,
        },
        {
          key: "side_red",
          group: "sidebar",
          title: "RED 视频（入口 + 视频流）",
          desc: "隐藏左侧「RED」入口并屏蔽 /red_video 视频流内容",
          defaultEnabled: true,
        },
        {
          key: "side_live",
          group: "sidebar",
          title: "直播入口",
          desc: "隐藏左侧边栏「直播」导航项",
          defaultEnabled: true,
        },
        {
          key: "side_publish",
          group: "sidebar",
          title: "发布入口",
          desc: "隐藏左侧边栏「发布」创作入口",
          defaultEnabled: false,
        },
        {
          key: "side_notification",
          group: "sidebar",
          title: "通知入口",
          desc: "隐藏左侧边栏「通知」导航项",
          defaultEnabled: false,
        },
        {
          key: "side_messages",
          group: "sidebar",
          title: "消息入口",
          desc: "隐藏左侧边栏「消息」私信导航项",
          defaultEnabled: false,
        },
        {
          key: "side_profile",
          group: "sidebar",
          title: "「我」个人主页入口",
          desc: "隐藏左侧边栏「我」个人主页入口",
          defaultEnabled: false,
        },
        {
          key: "side_more",
          group: "sidebar",
          title: "底部「更多 / 关于我们」",
          desc: "隐藏左侧边栏底部「更多」与「关于我们」菜单区",
          defaultEnabled: false,
        },
      ],
    },
    twitter: {
      id: "twitter",
      name: "X / Twitter",
      shortName: "X / 推特",
      domainsLabel: "x.com · twitter.com",
      accentColor: "#1D9BF0",
      searchSelectors: [
        "[data-testid='SearchBox_Search_Input']",
        "form[role='search'] input",
        "input[aria-label='Search query']",
      ],
      cardSelectors: {
        item: "article[data-testid='tweet']",
        title: "[data-testid='tweetText']",
      },
      groups: [
        { key: "core", title: "时间线与信息流屏蔽", collapsible: false },
        { key: "left_nav", title: "左侧导航栏与杂项入口", collapsible: true },
      ],
      modules: [
        {
          key: "home_feed",
          group: "core",
          title: "首页时间线信息流",
          desc: "隐藏主页 For You / Following 推文流（保留搜索、个人页与推文详情）",
          defaultEnabled: true,
        },
        {
          key: "for_you_tabs",
          group: "core",
          title: "主页顶部“为你推荐”切换栏",
          desc: "单独隐藏主页顶部 For You / Following 切换栏",
          defaultEnabled: false,
        },
        {
          key: "right_sidebar",
          group: "core",
          title: "右侧趋势榜与推荐关注",
          desc: "隐藏右侧趋势/推荐关注模块（保留顶部搜索框可用）",
          defaultEnabled: true,
        },
        {
          key: "explore_trends",
          group: "core",
          title: "探索页趋势流与入口",
          desc: "隐藏左侧 Explore 探索导航入口与 Explore 页趋势内容",
          defaultEnabled: true,
        },
        {
          key: "promoted_grok",
          group: "core",
          title: "推广广告与 Grok / Premium",
          desc: "隐藏信息流推广推文、Grok 抽屉及左侧 Grok/Premium 入口",
          defaultEnabled: true,
        },
        {
          key: "notification_badge",
          group: "core",
          title: "未读角标与标题计数",
          desc: "隐藏通知/私信图标未读圆点并移除标签页标题 (N) 计数",
          defaultEnabled: false,
        },
        {
          key: "nav_communities",
          group: "left_nav",
          title: "左侧「社群 / Lists / 书签」",
          desc: "隐藏左侧导航中的 Communities 社群与 Lists 入口",
          defaultEnabled: false,
        },
        {
          key: "nav_messages",
          group: "left_nav",
          title: "左侧「私信 Messages」",
          desc: "隐藏左侧导航中的私信入口与右下角消息悬浮抽屉",
          defaultEnabled: false,
        },
      ],
    },
  };

  function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function parseKeywordRuleLine(rawLine) {
    const trimmed = typeof rawLine === "string" ? rawLine.trim() : "";
    if (!trimmed || trimmed.startsWith("#")) return null;

    const regexMatch = /^\/(.+)\/([dgimsuvy]*)$/.exec(trimmed);
    if (regexMatch) {
      const source = regexMatch[1];
      const flags = regexMatch[2].replace(/g/g, "");
      try {
        new RegExp(source, flags);
        return { raw: trimmed, type: "regex", source, flags, valid: true };
      } catch (err) {
        return {
          raw: trimmed,
          type: "regex",
          source,
          flags,
          valid: false,
          error: err instanceof Error ? err.message : "Invalid RegExp",
        };
      }
    }

    return {
      raw: trimmed,
      type: "keyword",
      source: escapeRegex(trimmed),
      flags: "i",
      valid: true,
    };
  }

  function normalizeKeywordRules(rawList) {
    const list = Array.isArray(rawList)
      ? rawList
      : typeof rawList === "string"
        ? rawList.split(/\r?\n/)
        : [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const str = typeof item === "string" ? item.trim() : "";
      if (!str || str.startsWith("#") || seen.has(str)) continue;
      seen.add(str);
      out.push(str);
      if (out.length >= 200) break;
    }
    return out;
  }

  function compileKeywordRules(rawList) {
    const compiled = [];
    for (const line of normalizeKeywordRules(rawList)) {
      const parsed = parseKeywordRuleLine(line);
      if (parsed && parsed.valid) {
        try {
          compiled.push({
            raw: parsed.raw,
            regex: new RegExp(parsed.source, parsed.flags),
          });
        } catch {
          // Skip invalid expression
        }
      }
    }
    return compiled;
  }

  function buildDefaultModules(siteId) {
    const site = SITES[siteId];
    const modules = {};
    if (!site) return modules;
    for (const mod of site.modules) {
      modules[mod.key] = Boolean(mod.defaultEnabled);
    }
    return modules;
  }

  function createDefaultSiteConfig(siteId) {
    return {
      enabled: true,
      modules: buildDefaultModules(siteId),
    };
  }

  function cloneDefaultSettings() {
    const sites = {};
    for (const siteId of SITE_ORDER) {
      sites[siteId] = createDefaultSiteConfig(siteId);
    }
    return {
      version: SCHEMA_VERSION,
      globalEnabled: true,
      showCleanHint: false,
      slashSearchShortcut: true,
      keywordBlockEnabled: true,
      keywordRules: [],
      theme: "auto",
      sites,
    };
  }

  function mergeWithDefaults(stored) {
    const defaults = cloneDefaultSettings();
    if (!stored || typeof stored !== "object") {
      return defaults;
    }

    const storedVersion = typeof stored.version === "number" ? stored.version : 1;
    const migratedShowCleanHint =
      storedVersion < 2
        ? false
        : typeof stored.showCleanHint === "boolean"
          ? stored.showCleanHint
          : defaults.showCleanHint;

    const merged = {
      version: SCHEMA_VERSION,
      globalEnabled:
        typeof stored.globalEnabled === "boolean"
          ? stored.globalEnabled
          : defaults.globalEnabled,
      showCleanHint: migratedShowCleanHint,
      slashSearchShortcut:
        typeof stored.slashSearchShortcut === "boolean"
          ? stored.slashSearchShortcut
          : defaults.slashSearchShortcut,
      keywordBlockEnabled:
        typeof stored.keywordBlockEnabled === "boolean"
          ? stored.keywordBlockEnabled
          : defaults.keywordBlockEnabled,
      keywordRules: normalizeKeywordRules(stored.keywordRules),
      theme:
        stored.theme === "light" || stored.theme === "dark" || stored.theme === "auto"
          ? stored.theme
          : defaults.theme,
      sites: {},
    };

    const storedSites = stored.sites && typeof stored.sites === "object" ? stored.sites : {};
    for (const siteId of SITE_ORDER) {
      const defSite = defaults.sites[siteId];
      const rawSite =
        storedSites[siteId] && typeof storedSites[siteId] === "object" ? storedSites[siteId] : {};
      const rawMods =
        rawSite.modules && typeof rawSite.modules === "object" ? rawSite.modules : {};
      const mergedMods = {};

      for (const modKey of Object.keys(defSite.modules)) {
        mergedMods[modKey] =
          typeof rawMods[modKey] === "boolean" ? rawMods[modKey] : defSite.modules[modKey];
      }

      merged.sites[siteId] = {
        enabled: typeof rawSite.enabled === "boolean" ? rawSite.enabled : defSite.enabled,
        modules: mergedMods,
      };
    }

    return merged;
  }

  function storageGetRaw(area, key) {
    return new Promise((resolve) => {
      try {
        if (!area || typeof area.get !== "function") {
          resolve({ ok: false, value: undefined });
          return;
        }
        area.get([key], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve({ ok: false, value: undefined });
            return;
          }
          resolve({ ok: true, value: res ? res[key] : undefined });
        });
      } catch {
        resolve({ ok: false, value: undefined });
      }
    });
  }

  function storageSetRaw(area, key, value) {
    return new Promise((resolve) => {
      try {
        if (!area || typeof area.set !== "function") {
          resolve(false);
          return;
        }
        area.set({ [key]: value }, () => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(false);
            return;
          }
          resolve(true);
        });
      } catch {
        resolve(false);
      }
    });
  }

  async function readSettingsFromStorage() {
    if (typeof chrome === "undefined" || !chrome.storage) {
      return { raw: undefined, merged: cloneDefaultSettings(), source: "default" };
    }
    const localRes = await storageGetRaw(chrome.storage.local, STORAGE_KEY);
    const syncRes = chrome.storage.sync
      ? await storageGetRaw(chrome.storage.sync, STORAGE_KEY)
      : { ok: false, value: undefined };

    // Prefer local when present & newer/equal, otherwise adopt sync for cross-device continuity
    let chosen = undefined;
    let source = "default";
    if (localRes.ok && localRes.value && typeof localRes.value === "object") {
      chosen = localRes.value;
      source = "local";
      if (
        syncRes.ok &&
        syncRes.value &&
        typeof syncRes.value === "object" &&
        (syncRes.value.updatedAt || 0) > (localRes.value.updatedAt || 0)
      ) {
        chosen = syncRes.value;
        source = "sync";
      }
    } else if (syncRes.ok && syncRes.value && typeof syncRes.value === "object") {
      chosen = syncRes.value;
      source = "sync";
    }

    return {
      raw: chosen,
      merged: mergeWithDefaults(chosen),
      source,
    };
  }

  async function writeSettingsToStorage(settings) {
    const normalized = mergeWithDefaults(settings);
    const payload = { ...normalized, updatedAt: Date.now() };
    if (typeof chrome === "undefined" || !chrome.storage) {
      return normalized;
    }
    await storageSetRaw(chrome.storage.local, STORAGE_KEY, payload);
    if (chrome.storage.sync) {
      // Best-effort sync mirror; silently skips if quota exceeded (e.g. very large keyword list)
      await storageSetRaw(chrome.storage.sync, STORAGE_KEY, payload);
    }
    return normalized;
  }

  function detectSiteFromHostname(hostname) {
    if (!hostname || typeof hostname !== "string") return null;
    const h = hostname.toLowerCase();
    if (h === "bilibili.com" || h.endsWith(".bilibili.com")) return "bilibili";
    if (h === "youtube.com" || h.endsWith(".youtube.com")) return "youtube";
    if (h === "zhihu.com" || h.endsWith(".zhihu.com")) return "zhihu";
    if (h === "xiaohongshu.com" || h.endsWith(".xiaohongshu.com")) return "xiaohongshu";
    if (
      h === "x.com" ||
      h.endsWith(".x.com") ||
      h === "twitter.com" ||
      h.endsWith(".twitter.com")
    ) {
      return "twitter";
    }
    return null;
  }

  function classifyPageRoute(siteId, pathname, _search = "", hostname = "") {
    const path = (pathname || "/").toLowerCase();
    const host = (
      hostname || (typeof location !== "undefined" ? location.hostname : "")
    ).toLowerCase();

    switch (siteId) {
      case "bilibili": {
        if (host === "search.bilibili.com" || path.startsWith("/search")) return "search";
        if (path.startsWith("/video/") || path.startsWith("/bangumi/play")) return "watch";
        if (
          (host === "www.bilibili.com" || host === "bilibili.com" || host === "") &&
          (path === "/" || path === "/index.html")
        ) {
          return "home";
        }
        return "other";
      }
      case "youtube": {
        if (path === "/" || path === "") return "home";
        if (path.startsWith("/watch")) return "watch";
        if (path.startsWith("/results")) return "search";
        if (path.startsWith("/shorts")) return "shorts";
        if (path.startsWith("/feed/subscriptions")) return "subscriptions";
        return "other";
      }
      case "zhihu": {
        if (host === "zhuanlan.zhihu.com") return "detail";
        if (path.startsWith("/search")) return "search";
        if (path.startsWith("/question/") || path.startsWith("/p/")) return "detail";
        if (
          (host === "www.zhihu.com" || host === "zhihu.com" || host === "") &&
          (path === "/" || path === "/follow" || path === "/hot")
        ) {
          return "home";
        }
        return "other";
      }
      case "xiaohongshu": {
        if (path.startsWith("/browser_extension")) return "clean_search";
        if (path.startsWith("/search_result")) return "search";
        if (path.startsWith("/livelist") || path.startsWith("/live")) return "live";
        if (path.startsWith("/red_video")) return "red_video";
        if (path.startsWith("/ai_chat")) return "ai_chat";
        if (path.startsWith("/user")) return "profile";
        if (/^\/explore\/[0-9a-f]{12,}/.test(path) || path.startsWith("/discovery/item")) {
          return "detail";
        }
        if (path === "/" || path === "/explore" || path === "/explore/") {
          return "home";
        }
        return "other";
      }
      case "twitter": {
        if (path === "/" || path === "/home") return "home";
        if (path.startsWith("/explore") || path.startsWith("/i/trends")) return "explore";
        if (path.startsWith("/search")) return "search";
        if (path.includes("/status/")) return "detail";
        return "other";
      }
      default:
        return "other";
    }
  }

  const DEFAULT_SETTINGS = cloneDefaultSettings();

  globalThis.FeedFocusConfig = {
    STORAGE_KEY,
    CACHE_KEY,
    SCHEMA_VERSION,
    SITE_ORDER,
    SITES,
    DEFAULT_SETTINGS,
    parseKeywordRuleLine,
    normalizeKeywordRules,
    compileKeywordRules,
    createDefaultSiteConfig,
    cloneDefaultSettings,
    mergeWithDefaults,
    readSettingsFromStorage,
    writeSettingsToStorage,
    detectSiteFromHostname,
    classifyPageRoute,
  };
})();
