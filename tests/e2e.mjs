import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const searchPaths = [
  __dirname,
  path.resolve(__dirname, ".."),
  ...(process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter).filter(Boolean) : []),
];
const { chromium } = require(require.resolve("playwright", { paths: searchPaths }));
const EXT_PATH = path.resolve(__dirname, "..");

const MOCK_PAGES = {
  "https://www.bilibili.com/": `<!doctype html>
<html lang="zh-CN"><head><title>(2) 哔哩哔哩</title></head>
<body>
  <header class="bili-header">
    <div class="bili-header__bar">
      <ul class="left-entry">
        <li>
          <a href="/">首页Logo</a>
          <div class="is-bottom-start">首页悬停下拉菜单</div>
        </li>
        <li><a href="/anime">番剧</a></li>
        <li><a href="https://live.bilibili.com">直播</a></li>
      </ul>
      <div id="nav-searchform">
        <input class="nav-search-input" type="text" placeholder="大家都在搜：某热点" title="热搜词" />
      </div>
      <ul class="right-entry">
        <div class="right-entry__main">
          <div class="vip-entry">大会员</div>
          <div class="message-entry">消息</div>
          <div class="dynamic-entry">动态</div>
        </div>
      </ul>
      <div class="trending">热搜榜单</div>
    </div>
    <div class="bili-header__channel">分区栏</div>
  </header>
  <main class="bili-feed4-layout">
    <div class="bili-feed-card"><h3 class="bili-video-card__info--tit" title="震惊！必看标题党">震惊！必看标题党</h3></div>
    <div class="bili-feed-card"><h3 class="bili-video-card__info--tit" title="深度学习系统课程">深度学习系统课程</h3></div>
  </main>
  <div id="slide_ad">横幅广告</div>
  <footer class="bili-footer">页脚</footer>
</body></html>`,

  "https://www.bilibili.com/video/BV1xx411c7mD": `<!doctype html>
<html lang="zh-CN"><head><title>视频播放页</title></head>
<body>
  <div id="bilibili-player">播放器本体</div>
  <div class="recommend-list-v1">右侧推荐列表</div>
  <div class="bpx-player-ending-panel">
    <div class="bpx-player-ending-related">
      <div class="bpx-player-ending-related-item">推荐视频1</div>
      <div class="bpx-player-ending-related-item-cancel">取消连播</div>
      <div class="bpx-player-ending-related-item-countdown">5s</div>
    </div>
  </div>
  <bili-comments id="commentapp">评论区内容</bili-comments>
</body></html>`,

  "https://search.bilibili.com/all?keyword=test": `<!doctype html>
<html lang="zh-CN"><head><title>B站搜索</title></head>
<body>
  <div class="col_3" id="wrap-kw-hit">
    <div class="bili-video-card" id="card-kw-hit">
      <a href="https://www.bilibili.com/video/BV1WJ4m1u79n"><span class="bili-video-card__stats__duration">05:20</span></a>
      <div class="bili-video-card__stats--item"><span>2.5万</span></div>
      <h3 class="bili-video-card__info--tit" title="震惊！震惊部最新消息">震惊！震惊部最新消息</h3>
      <a href="https://space.bilibili.com/999999"><span class="bili-video-card__info--author">普通营销号</span></a>
    </div>
  </div>
  <div class="col_3" id="wrap-kw-safe">
    <div class="bili-video-card" id="card-kw-safe">
      <a href="https://www.bilibili.com/video/BV1NoTyzBEsx"><span class="bili-video-card__stats__duration">12:40</span></a>
      <div class="bili-video-card__stats--item"><span>8.6万</span></div>
      <h3 class="bili-video-card__info--tit" title="Rust 异步编程实战">Rust 异步编程实战</h3>
      <a href="https://space.bilibili.com/888888"><span class="bili-video-card__info--author">硬核技术君</span></a>
    </div>
  </div>
  <div class="col_3" id="wrap-whitelisted">
    <div class="bili-video-card" id="card-whitelisted">
      <a href="https://www.bilibili.com/video/BV1st411Y73m"><span class="bili-video-card__stats__duration">00:20</span></a>
      <div class="bili-video-card__stats--item"><span>120</span></div>
      <h3 class="bili-video-card__info--tit" title="震惊！收藏夹宝藏教程">震惊！收藏夹宝藏教程</h3>
      <a href="https://space.bilibili.com/351422438"><span class="bili-video-card__info--author">宝藏UP主</span></a>
    </div>
  </div>
  <div class="col_3" id="wrap-short-lowview">
    <div class="bili-video-card" id="card-short-lowview">
      <a href="https://www.bilibili.com/video/BV1Cz42187ju"><span class="bili-video-card__stats__duration">00:35</span></a>
      <div class="bili-video-card__stats--item"><span>320</span></div>
      <h3 class="bili-video-card__info--tit" title="水时长短视频">水时长短视频</h3>
      <a href="https://space.bilibili.com/777777"><span class="bili-video-card__info--author">路人甲</span></a>
    </div>
  </div>
  <div class="col_3" id="wrap-cheese">
    <div class="bili-video-card" id="card-cheese">
      <a href="https://www.bilibili.com/cheese/play/ep1234">课堂付费课</a>
      <h3 class="bili-video-card__info--tit" title="进阶付费课程">进阶付费课程</h3>
    </div>
  </div>
</body></html>`,

  "https://space.bilibili.com/351422438/favlist": `<!doctype html>
<html lang="zh-CN"><head><title>我的收藏夹</title></head>
<body>
  <div class="bili-video-card" id="fav-card-1">
    <a href="https://www.bilibili.com/video/BV1WJ4m1u79n"><span class="bili-video-card__stats__duration">00:15</span></a>
    <h3 class="bili-video-card__info--tit" title="震惊！我收藏的视频">震惊！我收藏的视频</h3>
  </div>
</body></html>`,

  "https://www.youtube.com/": `<!doctype html>
<html lang="en"><head><title>(3) YouTube</title></head>
<body>
  <header id="masthead-container">
    <a id="logo" href="/">YouTube</a>
    <input id="search" type="text" placeholder="Search" />
    <div id="buttons" class="ytd-masthead">
      <ytd-notification-topbar-button-renderer class="ytd-masthead">Bell</ytd-notification-topbar-button-renderer>
    </div>
  </header>
  <ytd-browse page-subtype="home">
    <ytd-rich-grid-renderer>Home Feed Grid</ytd-rich-grid-renderer>
    <ytd-reel-shelf-renderer>Shorts Shelf</ytd-reel-shelf-renderer>
    <ytd-radio-renderer>Mix Playlist</ytd-radio-renderer>
  </ytd-browse>
</body></html>`,

  "https://www.youtube.com/watch?v=test123": `<!doctype html>
<html lang="en"><head><title>Watch - YouTube</title></head>
<body>
  <ytd-watch-flexy flexy is-two-columns_>
    <div id="primary">
      <div id="movie_player">
        Video Player
        <button class="ytp-autonav-toggle-button" aria-checked="true" onclick="this.setAttribute('aria-checked','false')">Autoplay</button>
        <div class="html5-endscreen">End Screen Grid</div>
      </div>
      <ytd-comments id="comments">Video Comments</ytd-comments>
    </div>
    <div id="secondary" class="ytd-watch-flexy">
      <div id="items" class="ytd-watch-next-secondary-results-renderer">Sidebar Up Next</div>
    </div>
  </ytd-watch-flexy>
</body></html>`,

  "https://www.zhihu.com/": `<!doctype html>
<html lang="zh-CN"><head><title>知乎</title></head>
<body>
  <header class="AppHeader">
    <nav class="AppHeader-nav"><a href="https://www.zhihu.com/hot" id="zhihu-nav-hot">热榜Nav</a></nav>
    <div class="SearchBar-input"><input type="text" placeholder="知乎热搜词" /></div>
    <div class="AppHeader-Tabs"><a href="/hot">热榜</a><a href="/zvideo">视频</a></div>
  </header>
  <div class="Topstory-container">
    <div class="Topstory-mainColumn">
      <div class="Topstory-content">首页推荐信息流</div>
      <div class="HotList">热榜模块</div>
    </div>
    <div class="GlobalSideBar">右侧边栏</div>
  </div>
</body></html>`,

  "https://www.zhihu.com/question/123456": `<!doctype html>
<html lang="zh-CN"><head><title>知乎问题</title></head>
<body>
  <div class="Question-main">
    <div class="Question-mainColumn">
      <div class="QuestionAnswer-content">正文回答内容</div>
      <div class="Recommendations-Main">底部相关推荐</div>
    </div>
    <div class="Question-sideColumn">问题页侧边栏</div>
  </div>
</body></html>`,

  "https://www.xiaohongshu.com/browser_extension": `<!doctype html>
<html lang="zh-CN"><head><title>小红书</title></head>
<body>
  <div class="xhs-be-home-v2">
    <a class="xhs-be-home-v2-logo-link" href="/explore?source=xhs_extension">小红书</a>
    <div class="xhs-be-home-v2-main">
      <h1 class="xhs-be-home-v2-title">今天想搜点什么？</h1>
      <div class="xhs-be-search">
        <input class="xhs-be-search-input" type="text" />
        <div class="xhs-be-search-carousel"><span>在「小红书」中搜索你的问题</span></div>
      </div>
      <div class="xhs-be-hot-ranking xhs-be-home-v2-ranking">大家都在搜热榜</div>
    </div>
  </div>
</body></html>`,

  "https://www.xiaohongshu.com/explore?source=xhs_extension": `<!doctype html>
<html lang="zh-CN"><head><title>(5) 小红书</title></head>
<body>
  <div class="side-bar">
    <ul class="channel-list">
      <div class="channel-list-content">
        <li id="explore-guide-refresh"><a href="/explore"><svg><use href="#home"></use></svg><span>首页</span></a></li>
        <li id="nav-diandian"><a href="/ai_chat"><svg><use href="#aiChatNormal"></use></svg><span>点点</span></a></li>
        <li id="nav-red"><a href="/red_video"><svg><use href="#red"></use></svg><span>RED</span></a></li>
        <li id="nav-live"><a href="/livelist"><svg><use href="#live"></use></svg><span>直播</span></a></li>
        <li id="nav-publish"><a href="https://creator.xiaohongshu.com/publish/publish"><svg><use href="#creator"></use></svg><span>发布</span></a></li>
        <li id="nav-notif"><a title="通知" href="/notification"><span class="badge-container"><span class="count">9</span></span><span>通知</span></a></li>
        <li id="nav-msg"><a href="/chat"><svg><use href="#im_chat_tab"></use></svg><span>消息</span></a></li>
        <div id="nav-profile" class="bottom-menu-component"><svg><use href="#me"></use></svg><span>我</span></div>
      </div>
    </ul>
    <div id="explore-guide-menu" class="information-container">更多 / 关于我们</div>
  </div>
  <header class="header-container">
    <div class="wendian-wrapper">
      <div class="textarea-wrapper">
        <textarea id="search-input" name="aiSearchTextarea" class="textarea" placeholder="apple健康新功能"></textarea>
        <button class="wendian-btn"><span class="wendian-btn__text">问点点</span><span class="wendian-btn__badge">ai</span></button>
      </div>
      <div class="ai-dropdown-panel" id="ai-dropdown-empty">
        <div class="suggestion-section">
          <div class="suggestion-header"><span class="suggestion-title">猜你想搜</span></div>
          <div class="suggestion-item">apple健康新功能</div>
        </div>
        <div class="ai-might-ask-container">猜你想问</div>
      </div>
    </div>
    <div class="sug-box">传统猜你想搜</div>
  </header>
  <div class="channel-container">频道栏</div>
  <div class="feeds-container">发现页瀑布流</div>
  <div class="download-app-banner">下载 App</div>
</body></html>`,

  "https://www.xiaohongshu.com/explore": `<!doctype html>
<html lang="zh-CN"><head><title>小红书首页</title></head><body><div class="feeds-container">首页</div></body></html>`,

  "https://www.xiaohongshu.com/explore/67a1b2c3d4e5f60123456789": `<!doctype html>
<html lang="zh-CN"><head><title>笔记详情</title></head>
<body>
  <div id="exploreFeeds" class="explore-feeds-wrapper">背景首页推荐瀑布流</div>
  <div id="noteContainer" class="note-container">打开的笔记正文详情</div>
</body></html>`,

  "https://www.xiaohongshu.com/livelist": `<!doctype html>
<html lang="zh-CN"><head><title>小红书直播</title></head>
<body>
  <div class="side-bar">
    <ul class="channel-list">
      <div class="channel-list-content">
        <li id="nav-live"><a href="/livelist"><svg><use href="#live"></use></svg><span>直播</span></a></li>
        <li id="nav-publish"><a href="https://creator.xiaohongshu.com/publish/publish"><svg><use href="#creator"></use></svg><span>发布</span></a></li>
      </div>
    </ul>
  </div>
  <div class="xhs-live-list-container">
    <div id="liveList" class="liveList-container">
      <section class="live-item">直播间卡片</section>
    </div>
  </div>
</body></html>`,

  "https://www.xiaohongshu.com/search_result?keyword=ai": `<!doctype html>
<html lang="zh-CN"><head><title>小红书搜索</title></head>
<body>
  <header>
    <div class="wendian-wrapper">
      <div class="textarea-wrapper">
        <textarea id="search-input" name="aiSearchTextarea" class="textarea" placeholder="搜索热门笔记"></textarea>
      </div>
      <div class="ai-dropdown-panel" id="ai-dropdown-with-history">
        <div class="history-list"><div class="history-item">ai 教程</div></div>
        <div class="suggestion-section"><span class="suggestion-title">猜你想搜</span></div>
      </div>
    </div>
    <div class="sug-container-wrapper query-trending">
      <div class="sug-container query-trending">
        <div class="hotspot-list">小红书热搜</div>
      </div>
    </div>
  </header>
  <div class="query-note-wrapper">大家都在搜热点卡片</div>
  <div class="feeds-container">搜索结果列表</div>
</body></html>`,

  "https://x.com/home": `<!doctype html>
<html lang="en"><head><title>(4) Home / X</title></head>
<body>
  <header role="banner">
    <nav role="navigation">
      <a href="/explore" data-testid="AppTabBar_Explore_Link">Explore</a>
      <a href="/i/grok">Grok</a>
      <a href="/messages" data-testid="AppTabBar_DirectMessage_Link">Messages</a>
      <a href="/notifications"><svg></svg><div aria-label="3 unread">3</div></a>
    </nav>
  </header>
  <main role="main">
    <div data-testid="primaryColumn">
      <div><div><nav role="navigation"><div data-testid="ScrollSnap-List" role="tablist"><div role="tab">For you</div></div></nav></div></div>
      <section role="region" aria-label="Timeline: Your Home Timeline">Home Tweets Feed</section>
    </div>
    <div data-testid="sidebarColumn">
      <form role="search"><input data-testid="SearchBox_Search_Input" type="text" placeholder="Search" /></form>
      <aside role="complementary">Who to follow</aside>
      <section role="region" aria-label="Timeline: Trending now">Trends</section>
    </div>
  </main>
</body></html>`,

  "https://x.com/search?q=openai": `<!doctype html>
<html lang="en"><head><title>Search / X</title></head>
<body>
  <main role="main">
    <div data-testid="primaryColumn">
      <section role="region" aria-label="Timeline: Search timeline">Search Results Feed</section>
    </div>
    <div data-testid="sidebarColumn">
      <form role="search"><input data-testid="SearchBox_Search_Input" type="text" placeholder="Search" /></form>
      <aside role="complementary">Search Filters / Trends</aside>
    </div>
  </main>
</body></html>`,
};

async function launchExtensionBrowser() {
  const attempts = [
    { label: "Microsoft Edge", options: { channel: "msedge" } },
    { label: "Playwright Chromium", options: {} },
  ];

  for (const attempt of attempts) {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-e2e-"));
    let context = null;
    try {
      context = await chromium.launchPersistentContext(userDataDir, {
        ...attempt.options,
        headless: true,
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        args: [
          "--headless=new",
          `--disable-extensions-except=${EXT_PATH}`,
          `--load-extension=${EXT_PATH}`,
          "--no-first-run",
          "--no-default-browser-check",
        ],
      });

      let worker = context.serviceWorkers()[0];
      if (!worker) {
        worker = await context.waitForEvent("serviceworker", { timeout: 6000 });
      }
      const extensionId = new URL(worker.url()).host;
      console.log(`Launched ${attempt.label} with extensionId=${extensionId}`);
      return { context, worker, extensionId, userDataDir, browserLabel: attempt.label };
    } catch (err) {
      console.warn(
        `${attempt.label} could not load unpacked extension (${err.message}); trying fallback...`
      );
      if (context) await context.close().catch(() => {});
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  }
  throw new Error("Unable to launch any Chromium/Edge browser with MV3 unpacked extension");
}

async function getDisplay(page, selector) {
  return page.locator(selector).first().evaluate((el) => getComputedStyle(el).display);
}

async function getVisibility(page, selector) {
  return page.locator(selector).first().evaluate((el) => getComputedStyle(el).visibility);
}

const MOCK_BILI_API = {
  views: {
    BV1WJ4m1u79n: {
      owner: { name: "普通营销号", mid: 999999 },
      aid: 10001,
      pubdate: Math.floor(Date.now() / 1000) - 86400,
      duration: 320,
      tname: "手机游戏",
      stat: { view: 25000, like: 300, coin: 20, favorite: 600 }, // fav/coin ratio = 30!
      is_upower_exclusive: false,
      dimension: { width: 1920, height: 1080 },
    },
    BV1NoTyzBEsx: {
      owner: { name: "硬核技术君", mid: 888888 },
      aid: 10002,
      pubdate: Math.floor(Date.now() / 1000) - 86400,
      duration: 760,
      tname: "计算机技术",
      stat: { view: 86000, like: 6500, coin: 3200, favorite: 4800 }, // fav/coin ratio = 1.5
      is_upower_exclusive: false,
      dimension: { width: 1920, height: 1080 },
    },
    BV1Cz42187ju: {
      owner: { name: "路人甲", mid: 777777 },
      aid: 10003,
      pubdate: Math.floor(Date.now() / 1000) - 86400,
      duration: 35,
      tname: "日常",
      stat: { view: 320, like: 5, coin: 0, favorite: 2 },
      is_upower_exclusive: false,
      dimension: { width: 1080, height: 1920 }, // portrait!
    },
  },
  tags: {
    BV1WJ4m1u79n: [{ tag_name: "原神" }, { tag_name: "鸣潮" }, { tag_name: "手游对比" }],
    BV1NoTyzBEsx: [{ tag_name: "原神" }, { tag_name: "Rust" }, { tag_name: "编程" }],
    BV1Cz42187ju: [{ tag_name: "生活记录" }],
  },
};

async function installMockRoutes(context, apiStats = { calls: 0 }) {
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (Object.prototype.hasOwnProperty.call(MOCK_PAGES, url)) {
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: MOCK_PAGES[url],
      });
      return;
    }
    if (url.startsWith("https://api.bilibili.com/x/web-interface/view?")) {
      apiStats.calls += 1;
      const bvid = new URL(url).searchParams.get("bvid") || "";
      const data = MOCK_BILI_API.views[bvid];
      await route.fulfill({
        status: 200,
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify(data ? { code: 0, data } : { code: -404 }),
      });
      return;
    }
    if (url.startsWith("https://api.bilibili.com/x/web-interface/view/detail/tag?")) {
      apiStats.calls += 1;
      const bvid = new URL(url).searchParams.get("bvid") || "";
      const data = MOCK_BILI_API.tags[bvid] || [];
      await route.fulfill({
        status: 200,
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ code: 0, data }),
      });
      return;
    }
    if (url.startsWith("chrome-extension://")) {
      await route.continue();
      return;
    }
    await route.abort();
  });
}

async function runMockSuite() {
  const { context, worker, extensionId, userDataDir, browserLabel } = await launchExtensionBrowser();
  const workerErrors = [];
  const pageErrors = [];
  worker.on("pageerror", (err) => workerErrors.push(err.message));

  const apiStats = { calls: 0 };
  try {
    await installMockRoutes(context, apiStats);

    // 1. Verify initial storage initialized by background.js (v5 schema)
    let initialSettings = null;
    for (let i = 0; i < 20; i += 1) {
      initialSettings = await worker.evaluate(
        () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
      );
      if (initialSettings) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(initialSettings, "background.js should initialize ff_settings in chrome.storage.local");
    assert.equal(initialSettings.version, 5);
    assert.equal(initialSettings.globalEnabled, true);
    assert.equal(initialSettings.showCleanHint, false);
    assert.equal(initialSettings.keywordBlockEnabled, true);
    assert.deepEqual(initialSettings.keywordRules, []);
    assert.equal(initialSettings.filter.displayMode, "overlay");
    assert.equal(initialSettings.filter.skipUserLibraryPages, true);
    assert.deepEqual(Object.keys(initialSettings.sites).sort(), [
      "bilibili",
      "twitter",
      "xiaohongshu",
      "youtube",
      "zhihu",
    ]);

    // 2. Test Popup UI interactions, collapsible groups, v1 -> v5 migration & tjxwork JSON importer
    const popupPage = await context.newPage();
    popupPage.on("pageerror", (err) => pageErrors.push(`popup: ${err.message}`));
    await popupPage.goto(`chrome-extension://${extensionId}/popup/popup.html`, {
      waitUntil: "domcontentloaded",
    });

    const migratedV1 = await popupPage.evaluate(() =>
      globalThis.FeedFocusConfig.mergeWithDefaults({
        version: 1,
        globalEnabled: true,
        showCleanHint: true,
        slashSearchShortcut: true,
        keywordRules: ["标题党"],
        theme: "dark",
        sites: {
          bilibili: { enabled: true, modules: { comments: true } },
          xiaohongshu: { enabled: true, modules: { home_feed: false } },
        },
      })
    );
    assert.equal(migratedV1.version, 5);
    assert.equal(migratedV1.showCleanHint, false, "v1 -> v5 migration must disable showCleanHint");
    assert.deepEqual(migratedV1.filter.titleRules, ["标题党"]);
    assert.equal(migratedV1.sites.bilibili.modules.comments, true);
    assert.equal(migratedV1.sites.xiaohongshu.modules.clean_search_home, true);
    assert.equal(migratedV1.sites.xiaohongshu.modules.home_feed, false);
    assert.equal(migratedV1.sites.xiaohongshu.modules.live_feed, true);
    assert.equal(migratedV1.sites.xiaohongshu.modules.side_diandian, true);
    assert.equal(migratedV1.sites.xiaohongshu.modules.side_publish, false);

    // Verify tjxwork Userscript JSON compatibility converter
    const importedTj = await popupPage.evaluate(() =>
      globalThis.FeedFocusConfig.convertExternalConfig({
        blockedTitle_Switch: true,
        blockedTitle_UseRegular: true,
        blockedTitle_Array: ["震惊", "标题党"],
        blockedNameOrUid_Switch: true,
        blockedNameOrUid_UseRegular: false,
        blockedNameOrUid_Array: ["999999"],
        doubleBlockedTag_Switch: true,
        doubleBlockedTag_UseRegular: true,
        doubleBlockedTag_Array: ["原神|鸣潮"],
        whitelistNameOrUid_Switch: true,
        whitelistNameOrUid_Array: ["351422438"],
        blockedAboveFavoriteCoinRatio_Switch: true,
        blockedAboveFavoriteCoinRatio: 10,
        blockedOverlayOnlyDisplaysType_Switch: true,
        hideVideoMode_Switch: true,
      })
    );
    assert.ok(importedTj, "convertExternalConfig should detect tjxwork JSON");
    assert.equal(importedTj.filter.displayMode, "hide");
    assert.equal(importedTj.filter.overlayOnlyShowType, true);
    assert.equal(importedTj.filter.biliMaxFavCoinRatio, 10);
    assert.deepEqual(importedTj.filter.biliDoubleTagRules, ["/原神/|/鸣潮/"]);
    assert.deepEqual(importedTj.filter.whitelistAuthors, ["/^351422438$/"]);

    // Verify minimalist Popup layout: removed clutter elements are absent, gear button exists
    for (const removedSel of [
      "#global-toggle",
      "#keyword-btn",
      "#theme-btn",
      "#site-toggle",
      "#paused-overlay",
      "#global-status-badge",
      ".brand-sub",
    ]) {
      assert.equal(await popupPage.locator(removedSel).count(), 0, `${removedSel} should be removed from minimalist popup`);
    }
    assert.equal(await popupPage.locator("#settings-btn").count(), 1, "Popup header should have settings gear button");

    const tabCount = await popupPage.locator("#site-tabs .site-tab").count();
    assert.equal(tabCount, 5, "Expected 5 site tabs in popup");

    const expectedCheckboxCounts = {
      bilibili: 12,
      youtube: 10,
      zhihu: 9,
      xiaohongshu: 14,
      twitter: 8,
    };

    for (const [siteId, expectedModCount] of Object.entries(expectedCheckboxCounts)) {
      await popupPage.locator(`.site-tab[data-site="${siteId}"]`).click();
      const count = await popupPage.locator("#module-list input[data-module-key]").count();
      assert.equal(count, expectedModCount, `${siteId} checkbox count mismatch`);
    }

    // Xiaohongshu footer featured switch (clean_search_home) & collapsible sidebar group
    await popupPage.locator('.site-tab[data-site="xiaohongshu"]').click();
    const xhsCleanBtn = popupPage.locator('#site-footer .footer-mode-btn[data-module-key="clean_search_home"]');
    assert.equal(await xhsCleanBtn.count(), 1, "Xiaohongshu should render clean_search_home footer switch");
    assert.equal(await xhsCleanBtn.getAttribute("aria-checked"), "true");
    await xhsCleanBtn.click();
    assert.equal(await xhsCleanBtn.getAttribute("aria-checked"), "false");
    await xhsCleanBtn.click();
    assert.equal(await xhsCleanBtn.getAttribute("aria-checked"), "true");

    const xhsGroupToggle = popupPage.locator('[data-group-toggle="sidebar"]');
    assert.equal(await xhsGroupToggle.getAttribute("aria-expanded"), "false");
    await xhsGroupToggle.click();
    assert.equal(await xhsGroupToggle.getAttribute("aria-expanded"), "true");

    const clickPopupMenuAction = async (selector) => {
      await popupPage.locator("#choices-menu-btn").click();
      await popupPage.locator("#choices-menu").waitFor({ state: "visible" });
      await popupPage.locator(selector).click();
      await popupPage.waitForTimeout(100);
    };

    // Select All / Select None / Reset Default via corner ⋯ menu on bilibili
    await popupPage.locator('.site-tab[data-site="bilibili"]').click();
    await clickPopupMenuAction("#btn-select-all");
    let stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.comments, true);
    assert.equal(stored.sites.bilibili.modules.nav_messages, true);

    await clickPopupMenuAction("#btn-select-none");
    stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.home_feed, false);

    await clickPopupMenuAction("#btn-reset-site");
    stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.home_feed, true);
    assert.equal(stored.sites.bilibili.modules.comments, false);
    assert.equal(stored.sites.bilibili.modules.nav_membership, true);
    assert.equal(stored.sites.bilibili.modules.nav_messages, false);
    console.log("PASS: Minimalist Popup 5-platform tabs, footer mode switch, collapsible groups & ⋯ menu");

    // Open dedicated Settings page (secondary controls live here)
    const settingsPage = await context.newPage();
    settingsPage.on("pageerror", (err) => pageErrors.push(`settings: ${err.message}`));
    await settingsPage.goto(`chrome-extension://${extensionId}/settings/index.html`, {
      waitUntil: "domcontentloaded",
    });
    await settingsPage.waitForSelector("#general:not([hidden])");

    // Theme selector syncs between Settings page and Popup
    await settingsPage.locator("#theme-select").selectOption("light");
    await popupPage.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light");
    await settingsPage.locator("#theme-select").selectOption("auto");
    await popupPage.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "auto");
    console.log("PASS: Settings page loaded & theme synced to Popup");

    // 3. Bilibili: home, right-nav granular toggle, ending cancel button preservation, keyword blocking
    const biliHome = await context.newPage();
    biliHome.on("pageerror", (e) => pageErrors.push(`biliHome: ${e.message}`));
    await biliHome.goto("https://www.bilibili.com/", { waitUntil: "domcontentloaded" });
    await biliHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(biliHome, ".bili-feed4-layout"), "none");
    assert.equal(await getDisplay(biliHome, "#slide_ad"), "none");
    assert.equal(await getDisplay(biliHome, ".trending"), "none");
    assert.equal(await getVisibility(biliHome, ".left-entry > li:nth-child(2)"), "hidden");
    assert.equal(await getVisibility(biliHome, ".left-entry > li:first-child > .is-bottom-start"), "hidden");
    assert.equal(await getVisibility(biliHome, ".right-entry__main > .vip-entry"), "hidden");
    assert.equal(await getVisibility(biliHome, ".right-entry__main > .message-entry"), "visible");
    assert.equal(await biliHome.locator(".nav-search-input").getAttribute("placeholder"), "");
    assert.equal(await biliHome.title(), "哔哩哔哩", "Unread count prefix should be stripped from title");

    // Toggle Bilibili right-nav messages OFF (hide it) via collapsible group
    await popupPage.locator('.site-tab[data-site="bilibili"]').click();
    await popupPage.locator('[data-group-toggle="right_nav"]').click();
    await popupPage.locator('#module-list input[data-module-key="nav_messages"]').click({ force: true });
    await biliHome.waitForFunction(
      () => getComputedStyle(document.querySelector(".right-entry__main > .message-entry")).visibility === "hidden"
    );
    await clickPopupMenuAction("#btn-reset-site");

    // Bilibili video page: ending-related hidden, cancel/countdown preserved!
    const biliVideo = await context.newPage();
    await biliVideo.goto("https://www.bilibili.com/video/BV1xx411c7mD", {
      waitUntil: "domcontentloaded",
    });
    await biliVideo.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(biliVideo, ".recommend-list-v1"), "none");
    assert.equal(await getVisibility(biliVideo, ".bpx-player-ending-related"), "hidden");
    assert.equal(await getVisibility(biliVideo, ".bpx-player-ending-related-item-cancel"), "visible");
    assert.equal(await getVisibility(biliVideo, ".bpx-player-ending-related-item-countdown"), "visible");

    // Deep multi-dimensional filtering via dedicated Settings page (#blocking) on Bilibili search & favlist
    const biliSearch = await context.newPage();
    await biliSearch.goto("https://search.bilibili.com/all?keyword=test", {
      waitUntil: "domcontentloaded",
    });
    await biliSearch.waitForSelector('html[data-ff-active="true"]');
    // Non-video cheese course card on Bilibili search should be hidden automatically!
    assert.equal(await getDisplay(biliSearch, "#wrap-cheese"), "none");
    assert.equal(apiStats.calls, 0, "Zero Bilibili API calls should be made when no API rules are enabled");

    await settingsPage.locator('.side-nav a[data-section="blocking"]').click();
    await settingsPage.waitForSelector("#blocking:not([hidden])");

    // 3a. Title + Whitelist + DOM Duration (< 60s) — still ZERO API calls!
    await settingsPage.locator("#keyword-textarea").fill("震惊\n/^Rust/i");
    await settingsPage.locator("#whitelist-textarea").fill("351422438");
    await settingsPage.locator("#min-duration-input").fill("60");
    await settingsPage.locator("#btn-keyword-save").click();

    await biliSearch.waitForFunction(
      () =>
        document.getElementById("card-kw-hit").classList.contains("ff-keyword-blocked-card") &&
        document.getElementById("card-kw-safe").classList.contains("ff-keyword-blocked-card") &&
        document.getElementById("card-short-lowview").classList.contains("ff-keyword-blocked-card") &&
        !document.getElementById("card-whitelisted").classList.contains("ff-keyword-blocked-card")
    );
    assert.equal(
      apiStats.calls,
      0,
      "DOM-native title/whitelist/duration rules should block synchronously with 0 Bilibili API calls"
    );

    // Verify personal favourites page (space.bilibili.com) is protected by skipUserLibraryPages!
    const biliFav = await context.newPage();
    await biliFav.goto("https://space.bilibili.com/351422438/favlist", { waitUntil: "domcontentloaded" });
    await biliFav.waitForSelector('html[data-ff-active="true"]');
    await biliFav.waitForTimeout(120);
    assert.equal(
      await biliFav.locator("#fav-card-1").evaluate((el) => el.classList.contains("ff-keyword-blocked-card")),
      false,
      "Favourites / personal space must not have cards blocked"
    );
    await biliFav.close();

    // 3b. Bilibili Double-Tag (原神|鸣潮) + High Fav/Coin Ratio + Hide mode + Overlay-Only-Type + Peek!
    await settingsPage.locator("#keyword-textarea").fill("");
    await settingsPage.locator("#min-duration-input").fill("");
    await settingsPage.locator("#bili-double-tag-textarea").fill("原神|鸣潮");
    await settingsPage.locator("#bili-block-portrait").click({ force: true });
    await settingsPage.locator("#btn-keyword-save").click();

    // BV1WJ4m1u79n has BOTH 原神 & 鸣潮 -> blocked! BV1NoTyzBEsx only has 原神 + Rust -> NOT blocked!
    // BV1Cz42187ju is portrait (1080x1920) -> blocked!
    await biliSearch.waitForFunction(
      () =>
        document.getElementById("card-kw-hit").classList.contains("ff-keyword-blocked-card") &&
        !document.getElementById("card-kw-safe").classList.contains("ff-keyword-blocked-card") &&
        document.getElementById("card-short-lowview").classList.contains("ff-keyword-blocked-card")
    );
    assert.ok(apiStats.calls > 0, "On-demand Bilibili tag/view API should fire when tag/portrait rules enabled");
    assert.match(
      await biliSearch.locator("#card-kw-hit").getAttribute("data-ff-kw-label"),
      /双重标签屏蔽:\s*原神 \+ 鸣潮/
    );

    // Toggle overlayOnlyShowType -> hides matched words in label
    await settingsPage.locator("#filter-only-type").click({ force: true });
    await biliSearch.waitForFunction(
      () => document.getElementById("card-kw-hit").getAttribute("data-ff-kw-label") === "已按双重标签屏蔽"
    );

    // Switch displayMode to "hide" -> outer .col_3 wrapper collapses!
    await settingsPage.locator("#filter-display-mode").selectOption("hide");
    await biliSearch.waitForFunction(
      () => getComputedStyle(document.getElementById("wrap-kw-hit")).display === "none"
    );

    // Test temporary Peek mode (FF_TOGGLE_PEEK_BLOCKED) -> reveals hidden wrapper cleanly!
    await biliSearch.evaluate(() => document.documentElement.setAttribute("data-ff-peek-blocked", "true"));
    assert.notEqual(await getDisplay(biliSearch, "#wrap-kw-hit"), "none");
    await biliSearch.evaluate(() => document.documentElement.removeAttribute("data-ff-peek-blocked"));

    // Reset filter rules back to clean defaults
    await settingsPage.locator("#filter-display-mode").selectOption("overlay");
    await settingsPage.locator("#filter-only-type").click({ force: true });
    await settingsPage.locator("#bili-block-portrait").click({ force: true });
    await settingsPage.locator("#btn-keyword-clear").click();
    await biliSearch.waitForFunction(
      () => !document.getElementById("card-kw-hit").classList.contains("ff-keyword-blocked-card")
    );
    console.log("PASS: Deep multi-dimensional filter (Title, Whitelist, Duration, Double-Tags, Portrait, Hide/Peek & Library safety)");

    // 4. YouTube: home, mix_promos, autoplay click-disable, title unread count
    const ytHome = await context.newPage();
    await ytHome.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
    await ytHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(
      await getDisplay(ytHome, 'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer'),
      "none"
    );
    assert.equal(await getDisplay(ytHome, "ytd-reel-shelf-renderer"), "none");
    assert.equal(await getDisplay(ytHome, "ytd-radio-renderer"), "none");

    const ytWatch = await context.newPage();
    await ytWatch.goto("https://www.youtube.com/watch?v=test123", {
      waitUntil: "domcontentloaded",
    });
    await ytWatch.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(ytWatch, "#secondary.ytd-watch-flexy"), "none");
    assert.equal(await getDisplay(ytWatch, ".html5-endscreen"), "none");
    await ytWatch.waitForFunction(
      () => document.querySelector(".ytp-autonav-toggle-button")?.getAttribute("aria-checked") === "false"
    );
    console.log("PASS: YouTube home, shorts, mix/promos & autoplay auto-disable");

    // 5. Zhihu home & question detail safety
    const zhihuHome = await context.newPage();
    await zhihuHome.goto("https://www.zhihu.com/", { waitUntil: "domcontentloaded" });
    await zhihuHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(zhihuHome, ".Topstory-content"), "none");
    assert.equal(await getDisplay(zhihuHome, ".GlobalSideBar"), "none");
    assert.equal(await getDisplay(zhihuHome, ".HotList"), "none");
    const zhihuQuestion = await context.newPage();
    await zhihuQuestion.goto("https://www.zhihu.com/question/123456", {
      waitUntil: "domcontentloaded",
    });
    await zhihuQuestion.waitForSelector('html[data-ff-active="true"]');
    assert.notEqual(await getDisplay(zhihuQuestion, ".QuestionAnswer-content"), "none");
    console.log("PASS: Zhihu home feed, sidebar & question route safety");

    // 6. Xiaohongshu: Clean Search redirect (/explore -> /browser_extension), bypass (?source=xhs_extension),
    //    AI textarea placeholder, guess-you-want, live page, granular sidebar toggles
    const xhsRedirected = await context.newPage();
    await xhsRedirected.goto("https://www.xiaohongshu.com/explore", { waitUntil: "domcontentloaded" });
    await xhsRedirected.waitForURL("**/browser_extension**", { timeout: 8000 });
    await xhsRedirected.waitForSelector('html[data-ff-active="true"][data-ff-page="clean_search"]');
    assert.equal(await getDisplay(xhsRedirected, ".xhs-be-hot-ranking"), "none");
    assert.equal(await getDisplay(xhsRedirected, ".xhs-be-search-carousel"), "none");
    assert.notEqual(await getDisplay(xhsRedirected, "input.xhs-be-search-input"), "none");
    await xhsRedirected.waitForFunction(
      () => document.activeElement?.classList.contains("xhs-be-search-input")
    );
    await xhsRedirected.close();

    // Bypass via ?source=xhs_extension (top-left Logo link) should stay on /explore with full protections
    const xhsHome = await context.newPage();
    await xhsHome.goto("https://www.xiaohongshu.com/explore?source=xhs_extension", {
      waitUntil: "domcontentloaded",
    });
    await xhsHome.waitForSelector('html[data-ff-active="true"]');
    assert.ok(xhsHome.url().includes("/explore?source=xhs_extension"));

    // Home feed & promos hidden
    assert.equal(await getDisplay(xhsHome, ".feeds-container"), "none");
    assert.equal(await getDisplay(xhsHome, ".download-app-banner"), "none");

    // AI search textarea placeholder cleared & dropdown guess-you-want + empty panel hidden
    assert.equal(await xhsHome.locator("#search-input").getAttribute("placeholder"), "");
    assert.equal(await getDisplay(xhsHome, ".suggestion-section"), "none");
    assert.equal(await getDisplay(xhsHome, ".ai-might-ask-container"), "none");
    assert.equal(await getDisplay(xhsHome, "#ai-dropdown-empty"), "none");
    assert.equal(await getDisplay(xhsHome, ".wendian-btn"), "none");

    // Unread count stripped from title & badge hidden
    assert.equal(await getDisplay(xhsHome, ".badge-container .count"), "none");
    assert.equal(await xhsHome.title(), "小红书");

    // Granular sidebar defaults: diandian, red, live hidden; publish, notif, msg, profile, more visible
    assert.equal(await getDisplay(xhsHome, "#nav-diandian"), "none");
    assert.equal(await getDisplay(xhsHome, "#nav-red"), "none");
    assert.equal(await getDisplay(xhsHome, "#nav-live"), "none");
    assert.notEqual(await getDisplay(xhsHome, "#nav-publish"), "none");
    assert.notEqual(await getDisplay(xhsHome, "#nav-notif"), "none");
    assert.notEqual(await getDisplay(xhsHome, "#nav-msg"), "none");
    assert.notEqual(await getDisplay(xhsHome, "#nav-profile"), "none");
    assert.notEqual(await getDisplay(xhsHome, "#explore-guide-menu"), "none");

    // Live toggle in Popup: show live entry, hide messages entry
    await popupPage.locator('.site-tab[data-site="xiaohongshu"]').click();
    await popupPage.locator('#module-list input[data-module-key="side_live"]').click({ force: true });
    await xhsHome.waitForFunction(
      () => getComputedStyle(document.getElementById("nav-live")).display !== "none"
    );
    await popupPage.locator('#module-list input[data-module-key="side_messages"]').click({ force: true });
    await xhsHome.waitForFunction(
      () => getComputedStyle(document.getElementById("nav-msg")).display === "none"
    );
    await clickPopupMenuAction("#btn-reset-site");

    // Xiaohongshu /livelist page blocking
    const xhsLive = await context.newPage();
    await xhsLive.goto("https://www.xiaohongshu.com/livelist", { waitUntil: "domcontentloaded" });
    await xhsLive.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await xhsLive.evaluate(() => document.documentElement.dataset.ffPage), "live");
    assert.equal(await getDisplay(xhsLive, ".xhs-live-list-container"), "none");
    assert.equal(await getDisplay(xhsLive, "#nav-live"), "none");
    assert.notEqual(await getDisplay(xhsLive, "#nav-publish"), "none");

    // Xiaohongshu note detail modal (/explore/<noteId>): hides background #exploreFeeds while keeping #noteContainer visible!
    const xhsDetail = await context.newPage();
    await xhsDetail.goto("https://www.xiaohongshu.com/explore/67a1b2c3d4e5f60123456789", {
      waitUntil: "domcontentloaded",
    });
    await xhsDetail.waitForSelector('html[data-ff-active="true"][data-ff-page="detail"]');
    assert.equal(await getDisplay(xhsDetail, "#exploreFeeds"), "none");
    assert.notEqual(await getDisplay(xhsDetail, "#noteContainer"), "none");
    await xhsDetail.close();

    // Xiaohongshu /search_result: keeps results & history, hides guess-you-want, hotspots & query-note
    const xhsSearch = await context.newPage();
    await xhsSearch.goto("https://www.xiaohongshu.com/search_result?keyword=ai", {
      waitUntil: "domcontentloaded",
    });
    await xhsSearch.waitForSelector('html[data-ff-active="true"]');
    assert.notEqual(await getDisplay(xhsSearch, ".feeds-container"), "none");
    assert.notEqual(await getDisplay(xhsSearch, "#ai-dropdown-with-history"), "none");
    assert.notEqual(await getDisplay(xhsSearch, ".history-item"), "none");
    assert.equal(await getDisplay(xhsSearch, ".suggestion-section"), "none");
    assert.equal(await getDisplay(xhsSearch, ".hotspot-list"), "none");
    assert.equal(await getDisplay(xhsSearch, ".query-note-wrapper"), "none");
    assert.equal(await xhsSearch.locator("#search-input").getAttribute("placeholder"), "");
    console.log("PASS: Xiaohongshu AI search, live feed blocking, granular sidebar & search_result safety");

    // 7. X / Twitter
    const xHome = await context.newPage();
    await xHome.goto("https://x.com/home", { waitUntil: "domcontentloaded" });
    await xHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(
      await getDisplay(xHome, '[aria-label="Timeline: Your Home Timeline"]'),
      "none"
    );
    assert.notEqual(
      await getDisplay(xHome, '[data-testid="sidebarColumn"] form[role="search"]'),
      "none"
    );
    assert.equal(await getDisplay(xHome, 'header[role="banner"] a[href*="grok"]'), "none");

    // 8. Per-site toggle in Settings (#sites) + Global Master Switch in Settings (#general) & Popup resume banner
    await settingsPage.locator('.side-nav a[data-section="sites"]').click();
    await settingsPage.waitForSelector("#sites:not([hidden])");
    await settingsPage.locator('input[data-site-toggle="zhihu"]').click({ force: true });
    await zhihuHome.waitForFunction(
      () => getComputedStyle(document.querySelector(".Topstory-content")).display !== "none"
    );
    assert.equal(await getDisplay(biliHome, ".bili-feed4-layout"), "none", "Disabling Zhihu must not affect Bilibili");
    await popupPage.locator('.site-tab[data-site="zhihu"]').click();
    await popupPage.waitForSelector("#paused-notice:not([hidden])");
    await popupPage.locator("#paused-resume-btn").click();
    await popupPage.locator("#paused-notice").waitFor({ state: "hidden" });
    await zhihuHome.waitForFunction(
      () => getComputedStyle(document.querySelector(".Topstory-content")).display === "none"
    );

    await settingsPage.locator('.side-nav a[data-section="general"]').click();
    await settingsPage.waitForSelector("#general:not([hidden])");
    await settingsPage.locator("#global-enabled").click({ force: true });
    await popupPage.waitForSelector("#paused-notice:not([hidden])");

    await Promise.all([
      biliHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".bili-feed4-layout")).display !== "none"
      ),
      xhsHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".feeds-container")).display !== "none"
      ),
      xhsLive.waitForFunction(
        () => getComputedStyle(document.querySelector(".xhs-live-list-container")).display !== "none"
      ),
    ]);
    assert.equal(await xhsHome.locator("#search-input").getAttribute("placeholder"), "apple健康新功能");
    assert.equal(await biliHome.locator(".nav-search-input").getAttribute("placeholder"), "大家都在搜：某热点");

    await popupPage.locator("#paused-resume-btn").click();
    await popupPage.locator("#paused-notice").waitFor({ state: "hidden" });
    await xhsLive.waitForFunction(
      () => getComputedStyle(document.querySelector(".xhs-live-list-container")).display === "none"
    );
    console.log("PASS: Settings per-site toggle, Global Master Switch & Popup resume banner");

    assert.equal(workerErrors.length, 0, `Worker errors: ${workerErrors.join("; ")}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join("; ")}`);
    return { browserLabel };
  } finally {
    await context.close().catch(() => {});
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function runLiveSmoke() {
  const { context, extensionId, userDataDir, browserLabel } = await launchExtensionBrowser();
  const smokeErrors = [];

  try {
    // 1. Live Bilibili homepage
    const bili = await context.newPage();
    bili.on("pageerror", (e) => smokeErrors.push(`live-bili: ${e.message}`));
    await bili.goto("https://www.bilibili.com/", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await bili.waitForSelector('html[data-ff-active="true"]', { timeout: 10000 });
    await bili.waitForTimeout(1500);
    const biliInfo = await bili.evaluate(() => {
      const feed = document.querySelector(".bili-feed4-layout, .feed2");
      return {
        site: document.documentElement.dataset.ffSite,
        page: document.documentElement.dataset.ffPage,
        active: document.documentElement.getAttribute("data-ff-active"),
        hideHome: document.documentElement.getAttribute("data-ff-hide-home_feed"),
        feedMatched: Boolean(feed),
        feedDisplay: feed ? getComputedStyle(feed).display : null,
      };
    });
    console.log("LIVE SMOKE Bilibili:", JSON.stringify(biliInfo));
    assert.equal(biliInfo.site, "bilibili");
    assert.equal(biliInfo.active, "true");
    if (biliInfo.feedMatched) {
      assert.equal(biliInfo.feedDisplay, "none");
    }
    await bili.close();

    // 2. Live Xiaohongshu /livelist (verifies live feed blocking + granular sidebar on real site!)
    const xhsLive = await context.newPage();
    xhsLive.on("pageerror", (e) => smokeErrors.push(`live-xhs: ${e.message}`));
    await xhsLive.goto("https://www.xiaohongshu.com/livelist", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    await xhsLive.waitForSelector('html[data-ff-active="true"]', {
      state: "attached",
      timeout: 10000,
    });
    await xhsLive.waitForTimeout(2500);
    const xhsInfo = await xhsLive.evaluate(() => {
      const liveContainer = document.querySelector(".xhs-live-list-container");
      const redEntry = document.querySelector('.side-bar li:has(a[href*="/red_video"]), [data-ff-xhs-nav="red"]');
      const liveEntry = document.querySelector('.side-bar li:has(a[href*="/livelist"]), [data-ff-xhs-nav="live"]');
      const publishEntry = document.querySelector('.side-bar li:has(a[href*="creator.xiaohongshu.com"]), [data-ff-xhs-nav="publish"]');
      const input = document.querySelector("#search-input");
      return {
        pathname: location.pathname,
        site: document.documentElement.dataset.ffSite,
        page: document.documentElement.dataset.ffPage,
        active: document.documentElement.getAttribute("data-ff-active"),
        liveContainerDisplay: liveContainer ? getComputedStyle(liveContainer).display : null,
        redEntryDisplay: redEntry ? getComputedStyle(redEntry).display : null,
        liveEntryDisplay: liveEntry ? getComputedStyle(liveEntry).display : null,
        publishEntryDisplay: publishEntry ? getComputedStyle(publishEntry).display : null,
        placeholder: input ? input.getAttribute("placeholder") : null,
      };
    });
    console.log("LIVE SMOKE Xiaohongshu /livelist:", JSON.stringify(xhsInfo));
    assert.equal(xhsInfo.site, "xiaohongshu");
    assert.equal(xhsInfo.active, "true");
    if (xhsInfo.pathname.startsWith("/livelist")) {
      assert.equal(xhsInfo.page, "live");
      if (xhsInfo.liveContainerDisplay !== null) {
        assert.equal(xhsInfo.liveContainerDisplay, "none");
      }
      if (xhsInfo.redEntryDisplay !== null) {
        assert.equal(xhsInfo.redEntryDisplay, "none");
      }
      if (xhsInfo.liveEntryDisplay !== null) {
        assert.equal(xhsInfo.liveEntryDisplay, "none");
      }
      if (xhsInfo.publishEntryDisplay !== null) {
        assert.notEqual(xhsInfo.publishEntryDisplay, "none");
      }
      if (xhsInfo.placeholder !== null) {
        assert.equal(xhsInfo.placeholder, "");
      }
    }
    await xhsLive.close();

    // 2b. Live Xiaohongshu zero-jump DNR redirect (/explore -> /browser_extension at network layer, 0 /login bounce, 0 CLS!)
    const xhsClean = await context.newPage();
    const xhsNavUrls = [];
    xhsClean.on("framenavigated", (f) => {
      if (f === xhsClean.mainFrame()) xhsNavUrls.push(f.url());
    });
    xhsClean.on("pageerror", (e) => smokeErrors.push(`live-xhs-clean: ${e.message}`));
    await xhsClean.goto("https://www.xiaohongshu.com/explore", {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    await xhsClean.waitForSelector('html[data-ff-active="true"]', {
      state: "attached",
      timeout: 10000,
    });
    await xhsClean.waitForTimeout(2000);
    const xhsCleanInfo = await xhsClean.evaluate(() => {
      const ranking = document.querySelector(".xhs-be-hot-ranking");
      const carousel = document.querySelector(".xhs-be-search-carousel");
      const input = document.querySelector("input.xhs-be-search-input");
      return {
        url: location.href,
        site: document.documentElement.dataset.ffSite,
        page: document.documentElement.dataset.ffPage,
        active: document.documentElement.getAttribute("data-ff-active"),
        rankingDisplay: ranking ? getComputedStyle(ranking).display : null,
        carouselDisplay: carousel ? getComputedStyle(carousel).display : null,
        inputVisible: input ? getComputedStyle(input).display !== "none" : false,
        inputFocused: Boolean(input && document.activeElement === input),
      };
    });
    console.log("LIVE SMOKE Xiaohongshu DNR /explore -> /browser_extension:", JSON.stringify({ navs: xhsNavUrls, ...xhsCleanInfo }));
    assert.ok(
      xhsCleanInfo.url.startsWith("https://www.xiaohongshu.com/browser_extension"),
      `Expected network-layer DNR redirect straight to /browser_extension, got ${xhsCleanInfo.url}`
    );
    assert.ok(
      !xhsNavUrls.some((u) => u.includes("/login")),
      "Network-layer DNR redirect should never bounce through /login or render /explore"
    );
    assert.equal(xhsCleanInfo.site, "xiaohongshu");
    assert.equal(xhsCleanInfo.page, "clean_search");
    assert.equal(xhsCleanInfo.active, "true");
    if (xhsCleanInfo.rankingDisplay !== null) {
      assert.equal(xhsCleanInfo.rankingDisplay, "none");
    }
    if (xhsCleanInfo.carouselDisplay !== null) {
      assert.equal(xhsCleanInfo.carouselDisplay, "none");
    }
    assert.equal(xhsCleanInfo.inputVisible, true);
    await xhsClean.close().catch(() => {});

    // 3. Live YouTube homepage
    const yt = await context.newPage();
    yt.on("pageerror", (e) => smokeErrors.push(`live-yt: ${e.message}`));
    await yt.goto("https://www.youtube.com/", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    await yt.waitForSelector('html[data-ff-active="true"]', { state: "attached", timeout: 10000 });
    await yt.waitForTimeout(1500);
    const ytInfo = await yt.evaluate(() => {
      const grid = document.querySelector(
        'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer, ytd-browse[page-subtype="home"] #contents, div#home-page-skeleton'
      );
      return {
        site: document.documentElement.dataset.ffSite,
        page: document.documentElement.dataset.ffPage,
        active: document.documentElement.getAttribute("data-ff-active"),
        gridMatched: Boolean(grid),
        gridDisplay: grid ? getComputedStyle(grid).display : null,
      };
    });
    console.log("LIVE SMOKE YouTube:", JSON.stringify(ytInfo));
    assert.equal(ytInfo.site, "youtube");
    assert.equal(ytInfo.active, "true");
    if (ytInfo.gridMatched) {
      assert.equal(ytInfo.gridDisplay, "none");
    }
    await yt.close().catch(() => {});

    console.log(`PASS: Live smoke tests completed on ${browserLabel} (extensionId=${extensionId})`);
  } finally {
    await context.close().catch(() => {});
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function main() {
  const { browserLabel } = await runMockSuite();
  await runLiveSmoke();
  console.log(`\nALL E2E & LIVE SMOKE TESTS PASSED (${browserLabel})`);
}

main().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
