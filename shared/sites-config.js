(() => {
  "use strict";

  const STORAGE_KEY = "ff_settings";
  const CACHE_KEY = "__ff_site_cache_v1__";

  const SITE_ORDER = ["bilibili", "youtube", "zhihu", "xiaohongshu", "twitter"];

  const SITES = {
    bilibili: {
      id: "bilibili",
      name: "Bilibili",
      shortName: "B站",
      domainsLabel: "bilibili.com",
      accentColor: "#FB7299",
      searchSelectors: [
        ".nav-search-input",
        ".nav-search-keyword",
        "input.search-input-el",
        "input.nav-search-content",
        "#nav-searchform input",
      ],
      modules: [
        {
          key: "home_feed",
          title: "首页推荐流与分区栏",
          desc: "隐藏 B 站首页推荐视频瀑布流、分区导航与底栏",
          defaultEnabled: true,
        },
        {
          key: "video_recom",
          title: "播放页推荐与片尾连播",
          desc: "隐藏播放页右侧相关推荐列表与播放器片尾推荐",
          defaultEnabled: true,
        },
        {
          key: "comments",
          title: "评论区",
          desc: "隐藏视频与动态页面下方的评论区内容",
          defaultEnabled: false,
        },
        {
          key: "search_recom",
          title: "热搜榜单与搜索词提示",
          desc: "隐藏搜索下拉热搜榜、话题榜并清空搜索框默认诱导词",
          defaultEnabled: true,
        },
        {
          key: "nav_distractions",
          title: "顶栏娱乐入口与动态红点",
          desc: "保留图标占位隐藏左上角番剧/直播/游戏入口及动态红点",
          defaultEnabled: true,
        },
        {
          key: "ads_promo",
          title: "推广卡片与游戏广告",
          desc: "隐藏信息流推广卡片、横幅广告与右侧游戏卡片",
          defaultEnabled: true,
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
      modules: [
        {
          key: "home_feed",
          title: "首页推荐视频流",
          desc: "隐藏 YouTube 主页算法推荐网格与加载骨架屏",
          defaultEnabled: true,
        },
        {
          key: "video_sidebar",
          title: "播放页右侧推荐栏",
          desc: "隐藏播放页右侧“接下来播放”与相关推荐视频列表",
          defaultEnabled: true,
        },
        {
          key: "shorts",
          title: "Shorts 短视频全站屏蔽",
          desc: "隐藏首页/搜索/侧边栏中的 Shorts 入口、货架与视频",
          defaultEnabled: true,
        },
        {
          key: "endscreen_cards",
          title: "片尾推荐墙与悬浮卡片",
          desc: "隐藏视频结尾推荐网格、信息卡片与暂停推荐浮层",
          defaultEnabled: true,
        },
        {
          key: "comments",
          title: "评论区与直播聊天室",
          desc: "隐藏视频下方评论区以及直播右侧实时聊天面板",
          defaultEnabled: false,
        },
        {
          key: "explore_trending",
          title: "探索/时下流行与搜索推荐块",
          desc: "隐藏 Explore/Trending 入口与搜索结果穿插推荐货架",
          defaultEnabled: true,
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
      modules: [
        {
          key: "home_feed",
          title: "首页推荐与关注信息流",
          desc: "隐藏知乎首页推荐流与瀑布流卡片（不影响搜索与问答页）",
          defaultEnabled: true,
        },
        {
          key: "hot_list",
          title: "知乎热榜入口与榜单",
          desc: "隐藏顶部与首页“热榜”标签页及热榜列表内容",
          defaultEnabled: true,
        },
        {
          key: "right_sidebar",
          title: "右侧边栏与杂项卡片",
          desc: "隐藏首页与问题页右侧边栏并使主栏居中显示",
          defaultEnabled: true,
        },
        {
          key: "search_discover",
          title: "搜索发现与热搜诱导词",
          desc: "隐藏搜索框下拉热搜发现并清空输入框默认热词占位",
          defaultEnabled: true,
        },
        {
          key: "related_recommends",
          title: "问答与文章底部相关推荐",
          desc: "隐藏回答页与专栏页下方的“相关推荐”阅读卡片",
          defaultEnabled: true,
        },
        {
          key: "ads_video",
          title: "信息流广告与视频专区",
          desc: "隐藏首页推广广告卡片与导航栏视频流入口",
          defaultEnabled: true,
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
        "input#search-input",
        "input.search-input",
        ".input-box input",
      ],
      modules: [
        {
          key: "home_feed",
          title: "首页发现与推荐瀑布流",
          desc: "隐藏发现页信息流与频道栏（保留搜索结果与个人主页）",
          defaultEnabled: true,
        },
        {
          key: "search_suggest",
          title: "猜你想搜与热搜推荐",
          desc: "隐藏“猜你想搜”候选词条并清空搜索框引导词",
          defaultEnabled: true,
        },
        {
          key: "comments",
          title: "笔记详情评论区",
          desc: "隐藏笔记弹窗与详情页右侧评论列表",
          defaultEnabled: false,
        },
        {
          key: "notification_badge",
          title: "通知数字小红点",
          desc: "隐藏左侧边栏通知入口的未读数字红点徽章",
          defaultEnabled: true,
        },
        {
          key: "promos_floating",
          title: "App 下载横幅与悬浮杂项",
          desc: "隐藏网页端底部/顶部 App 下载引导条与悬浮按钮组",
          defaultEnabled: true,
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
      modules: [
        {
          key: "home_feed",
          title: "首页时间线信息流",
          desc: "隐藏主页 For You / Following 推文流（保留搜索、个人页与推文详情）",
          defaultEnabled: true,
        },
        {
          key: "for_you_tabs",
          title: "主页顶部“为你推荐”切换栏",
          desc: "单独隐藏主页顶部 For You / Following 切换栏",
          defaultEnabled: false,
        },
        {
          key: "right_sidebar",
          title: "右侧趋势榜与推荐关注",
          desc: "隐藏右侧趋势/推荐关注模块（保留顶部搜索框可用）",
          defaultEnabled: true,
        },
        {
          key: "explore_trends",
          title: "探索页趋势流与入口",
          desc: "隐藏左侧 Explore 探索导航入口与 Explore 页趋势内容",
          defaultEnabled: true,
        },
        {
          key: "promoted_grok",
          title: "推广广告与 Grok / Premium",
          desc: "隐藏信息流推广推文、Grok 抽屉及 Premium 付费入口",
          defaultEnabled: true,
        },
        {
          key: "notification_badge",
          title: "导航栏未读消息角标",
          desc: "隐藏通知与私信图标上的未读计数圆点",
          defaultEnabled: false,
        },
      ],
    },
  };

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
      version: 2,
      globalEnabled: true,
      showCleanHint: false,
      slashSearchShortcut: true,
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
      version: 2,
      globalEnabled:
        typeof stored.globalEnabled === "boolean"
          ? stored.globalEnabled
          : defaults.globalEnabled,
      showCleanHint: migratedShowCleanHint,
      slashSearchShortcut:
        typeof stored.slashSearchShortcut === "boolean"
          ? stored.slashSearchShortcut
          : defaults.slashSearchShortcut,
      theme:
        stored.theme === "light" || stored.theme === "dark" || stored.theme === "auto"
          ? stored.theme
          : defaults.theme,
      sites: {},
    };

    const storedSites = stored.sites && typeof stored.sites === "object" ? stored.sites : {};
    for (const siteId of SITE_ORDER) {
      const defSite = defaults.sites[siteId];
      const rawSite = storedSites[siteId] && typeof storedSites[siteId] === "object"
        ? storedSites[siteId]
        : {};
      const rawMods = rawSite.modules && typeof rawSite.modules === "object" ? rawSite.modules : {};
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
    const host = (hostname || (typeof location !== "undefined" ? location.hostname : "")).toLowerCase();

    switch (siteId) {
      case "bilibili": {
        if (host === "search.bilibili.com" || path.startsWith("/search")) return "search";
        if (path.startsWith("/video/") || path.startsWith("/bangumi/play")) return "watch";
        if ((host === "www.bilibili.com" || host === "bilibili.com" || host === "") &&
            (path === "/" || path === "/index.html")) {
          return "home";
        }
        return "other";
      }
      case "youtube": {
        if (path === "/" || path === "") return "home";
        if (path.startsWith("/watch")) return "watch";
        if (path.startsWith("/results")) return "search";
        if (path.startsWith("/shorts")) return "shorts";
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
        if (path.startsWith("/search_result")) return "search";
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
    SITE_ORDER,
    SITES,
    DEFAULT_SETTINGS,
    createDefaultSiteConfig,
    cloneDefaultSettings,
    mergeWithDefaults,
    detectSiteFromHostname,
    classifyPageRoute,
  };
})();
