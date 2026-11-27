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
<html lang="zh-CN"><head><title>哔哩哔哩</title></head>
<body>
  <header class="bili-header">
    <div class="bili-header__bar">
      <ul class="left-entry">
        <li><a href="/">首页Logo</a></li>
        <li><a href="/anime">番剧</a></li>
        <li><a href="https://live.bilibili.com">直播</a></li>
      </ul>
      <div id="nav-searchform">
        <input class="nav-search-input" type="text" placeholder="大家都在搜：某热点" title="热搜词" />
      </div>
      <div class="trending">热搜榜单</div>
    </div>
    <div class="bili-header__channel">分区栏</div>
  </header>
  <main class="bili-feed4-layout">
    <div class="bili-feed-card">推荐视频流</div>
  </main>
  <div id="slide_ad">横幅广告</div>
  <footer class="bili-footer">页脚</footer>
</body></html>`,

  "https://www.bilibili.com/video/BV1xx411c7mD": `<!doctype html>
<html lang="zh-CN"><head><title>视频播放页</title></head>
<body>
  <div id="bilibili-player">播放器本体</div>
  <div class="recommend-list-v1">右侧推荐列表</div>
  <div class="bpx-player-ending-related">片尾推荐</div>
  <bili-comments id="commentapp">评论区内容</bili-comments>
</body></html>`,

  "https://www.youtube.com/": `<!doctype html>
<html lang="en"><head><title>YouTube</title></head>
<body>
  <header id="masthead-container">
    <input id="search" type="text" placeholder="Search" />
  </header>
  <ytd-browse page-subtype="home">
    <ytd-rich-grid-renderer>Home Feed Grid</ytd-rich-grid-renderer>
    <ytd-reel-shelf-renderer>Shorts Shelf</ytd-reel-shelf-renderer>
  </ytd-browse>
</body></html>`,

  "https://www.youtube.com/watch?v=test123": `<!doctype html>
<html lang="en"><head><title>Watch - YouTube</title></head>
<body>
  <ytd-watch-flexy flexy is-two-columns_>
    <div id="primary">
      <div id="movie_player">
        Video Player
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

  "https://www.xiaohongshu.com/explore": `<!doctype html>
<html lang="zh-CN"><head><title>小红书</title></head>
<body>
  <header>
    <input id="search-input" class="search-input" type="text" placeholder="搜索热门笔记" />
    <div class="sug-box">猜你想搜</div>
    <a href="/notification"><span class="badge-container"><span class="count">9</span></span></a>
  </header>
  <div class="channel-container">频道栏</div>
  <div class="feeds-container">发现页瀑布流</div>
  <div class="download-app-banner">下载 App</div>
</body></html>`,

  "https://www.xiaohongshu.com/search_result?keyword=ai": `<!doctype html>
<html lang="zh-CN"><head><title>小红书搜索</title></head>
<body>
  <header>
    <input id="search-input" class="search-input" type="text" placeholder="搜索热门笔记" />
    <div class="sug-box">猜你想搜</div>
  </header>
  <div class="feeds-container">搜索结果列表</div>
</body></html>`,

  "https://x.com/home": `<!doctype html>
<html lang="en"><head><title>Home / X</title></head>
<body>
  <header role="banner">
    <nav role="navigation">
      <a href="/explore" data-testid="AppTabBar_Explore_Link">Explore</a>
      <a href="/i/grok">Grok</a>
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
      console.warn(`${attempt.label} could not load unpacked extension (${err.message}); trying fallback...`);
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

async function installMockRoutes(context) {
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

  try {
    await installMockRoutes(context);

    // 1. Verify initial storage initialized by background.js
    let initialSettings = null;
    for (let i = 0; i < 20; i += 1) {
      initialSettings = await worker.evaluate(
        () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
      );
      if (initialSettings) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(initialSettings, "background.js should initialize ff_settings in chrome.storage.local");
    assert.equal(initialSettings.version, 2);
    assert.equal(initialSettings.globalEnabled, true);
    assert.equal(initialSettings.showCleanHint, false);
    assert.deepEqual(Object.keys(initialSettings.sites).sort(), [
      "bilibili",
      "twitter",
      "xiaohongshu",
      "youtube",
      "zhihu",
    ]);

    // 2. Test Popup UI interactions & v1 -> v2 migration
    const popupPage = await context.newPage();
    popupPage.on("pageerror", (err) => pageErrors.push(`popup: ${err.message}`));
    await popupPage.goto(`chrome-extension://${extensionId}/popup/popup.html`, {
      waitUntil: "domcontentloaded",
    });

    const migrated = await popupPage.evaluate(() =>
      globalThis.FeedFocusConfig.mergeWithDefaults({
        version: 1,
        globalEnabled: true,
        showCleanHint: true,
        slashSearchShortcut: true,
        theme: "dark",
        sites: {
          bilibili: {
            enabled: true,
            modules: { comments: true },
          },
        },
      })
    );
    assert.equal(migrated.version, 2);
    assert.equal(migrated.showCleanHint, false, "v1 -> v2 migration must disable showCleanHint");
    assert.equal(migrated.theme, "dark");
    assert.equal(migrated.sites.bilibili.modules.comments, true);

    const tabCount = await popupPage.locator("#site-tabs .site-tab").count();
    assert.equal(tabCount, 5, "Expected 5 site tabs in popup");

    const expectedCounts = {
      bilibili: 6,
      youtube: 6,
      zhihu: 6,
      xiaohongshu: 5,
      twitter: 6,
    };

    for (const [siteId, expectedModCount] of Object.entries(expectedCounts)) {
      await popupPage.locator(`.site-tab[data-site="${siteId}"]`).click();
      const count = await popupPage.locator("#module-list input[data-module-key]").count();
      assert.equal(count, expectedModCount, `${siteId} module count mismatch`);
    }

    // Select All / Select None / Reset Default on bilibili
    await popupPage.locator('.site-tab[data-site="bilibili"]').click();
    await popupPage.locator("#btn-select-all").click();
    await popupPage.waitForTimeout(100);
    let stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.comments, true);

    await popupPage.locator("#btn-select-none").click();
    await popupPage.waitForTimeout(100);
    stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.home_feed, false);

    await popupPage.locator("#btn-reset-site").click();
    await popupPage.waitForTimeout(100);
    stored = await worker.evaluate(
      () => new Promise((r) => chrome.storage.local.get(["ff_settings"], (res) => r(res.ff_settings)))
    );
    assert.equal(stored.sites.bilibili.modules.home_feed, true);
    assert.equal(stored.sites.bilibili.modules.comments, false);
    console.log("PASS: Popup 5-platform tabs & batch controls");

    // 3. Test all 5 platforms on mock routes
    const biliHome = await context.newPage();
    biliHome.on("pageerror", (e) => pageErrors.push(`biliHome: ${e.message}`));
    await biliHome.goto("https://www.bilibili.com/", { waitUntil: "domcontentloaded" });
    await biliHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(biliHome, ".bili-feed4-layout"), "none");
    assert.equal(await getDisplay(biliHome, "#slide_ad"), "none");
    assert.equal(await getDisplay(biliHome, ".trending"), "none");
    assert.equal(await biliHome.locator("#ff-clean-home-banner").count(), 0, "Banner should be off by default");
    assert.equal(await getVisibility(biliHome, ".left-entry > li:nth-child(2)"), "hidden");
    assert.equal(await getVisibility(biliHome, ".left-entry > li:first-child"), "visible");
    assert.equal(
      await biliHome.locator(".nav-search-input").getAttribute("placeholder"),
      ""
    );

    // Enable optional clean hint toast via popup -> verifies bottom-right position + 2.2s auto-dismiss
    await popupPage.locator("#pref-show-hint").check({ force: true });
    await biliHome.waitForSelector("#ff-clean-home-banner", { state: "visible" });
    const toastStyle = await biliHome.locator("#ff-clean-home-banner").evaluate((el) => {
      const s = getComputedStyle(el);
      return { display: s.display, right: s.right, bottom: s.bottom };
    });
    assert.equal(toastStyle.display, "flex");
    assert.equal(toastStyle.right, "20px");
    assert.equal(toastStyle.bottom, "20px");
    await biliHome.waitForFunction(
      () => {
        const el = document.getElementById("ff-clean-home-banner");
        return el && el.getAttribute("data-ff-dismissed") === "true" && getComputedStyle(el).display === "none";
      },
      null,
      { timeout: 5000 }
    );
    await popupPage.locator("#pref-show-hint").uncheck({ force: true });
    await biliHome.waitForFunction(() => !document.getElementById("ff-clean-home-banner"));

    // '/' shortcut focuses search box on Bilibili
    await biliHome.locator("body").click();
    await biliHome.keyboard.press("/");
    const biliFocusedClass = await biliHome.evaluate(() => document.activeElement?.className || "");
    assert.ok(biliFocusedClass.includes("nav-search-input"), "Pressing / should focus Bili search");

    // Bilibili video page & live comment toggle
    const biliVideo = await context.newPage();
    await biliVideo.goto("https://www.bilibili.com/video/BV1xx411c7mD", {
      waitUntil: "domcontentloaded",
    });
    await biliVideo.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(biliVideo, "#bilibili-player"), "block");
    assert.equal(await getDisplay(biliVideo, ".recommend-list-v1"), "none");
    assert.equal(await getVisibility(biliVideo, ".bpx-player-ending-related"), "hidden");
    assert.notEqual(await getDisplay(biliVideo, "bili-comments"), "none");

    // Toggle comments ON via popup without reload
    await popupPage.locator('.site-tab[data-site="bilibili"]').click();
    await popupPage.locator('#module-list input[data-module-key="comments"]').click({ force: true });
    await biliVideo.waitForFunction(
      () => getComputedStyle(document.querySelector("bili-comments")).display === "none"
    );
    // Reset bilibili defaults back
    await popupPage.locator("#btn-reset-site").click();
    await biliVideo.waitForFunction(
      () => getComputedStyle(document.querySelector("bili-comments")).display !== "none"
    );
    console.log("PASS: Bilibili home, video page, nav space-preserve, placeholder & live toggle");

    // YouTube home & watch
    const ytHome = await context.newPage();
    await ytHome.goto("https://www.youtube.com/", { waitUntil: "domcontentloaded" });
    await ytHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(
      await getDisplay(ytHome, 'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer'),
      "none"
    );
    assert.equal(await getDisplay(ytHome, "ytd-reel-shelf-renderer"), "none");
    assert.notEqual(await getDisplay(ytHome, "input#search"), "none");

    await ytHome.locator("body").click();
    await ytHome.keyboard.press("/");
    assert.equal(await ytHome.evaluate(() => document.activeElement?.id), "search");

    const ytWatch = await context.newPage();
    await ytWatch.goto("https://www.youtube.com/watch?v=test123", {
      waitUntil: "domcontentloaded",
    });
    await ytWatch.waitForSelector('html[data-ff-active="true"]');
    assert.notEqual(await getDisplay(ytWatch, "#movie_player"), "none");
    assert.equal(await getDisplay(ytWatch, "#secondary.ytd-watch-flexy"), "none");
    assert.equal(await getDisplay(ytWatch, ".html5-endscreen"), "none");
    assert.notEqual(await getDisplay(ytWatch, "#comments"), "none");
    console.log("PASS: YouTube home, shorts, watch sidebar/endscreen & / shortcut");

    // Zhihu home & question detail route safety
    const zhihuHome = await context.newPage();
    await zhihuHome.goto("https://www.zhihu.com/", { waitUntil: "domcontentloaded" });
    await zhihuHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(zhihuHome, ".Topstory-content"), "none");
    assert.equal(await getDisplay(zhihuHome, ".GlobalSideBar"), "none");
    assert.equal(await getDisplay(zhihuHome, ".HotList"), "none");
    assert.equal(await getDisplay(zhihuHome, "#zhihu-nav-hot"), "none");
    assert.equal(
      await zhihuHome.locator(".SearchBar-input input").getAttribute("placeholder"),
      ""
    );

    const zhihuQuestion = await context.newPage();
    await zhihuQuestion.goto("https://www.zhihu.com/question/123456", {
      waitUntil: "domcontentloaded",
    });
    await zhihuQuestion.waitForSelector('html[data-ff-active="true"]');
    assert.notEqual(await getDisplay(zhihuQuestion, ".QuestionAnswer-content"), "none");
    assert.equal(await getDisplay(zhihuQuestion, ".Question-sideColumn"), "none");
    assert.equal(await getDisplay(zhihuQuestion, ".Recommendations-Main"), "none");
    console.log("PASS: Zhihu home feed, sidebar, hotlist & question route safety");

    // Xiaohongshu explore & search route safety + SPA pushState transition
    const xhsHome = await context.newPage();
    await xhsHome.goto("https://www.xiaohongshu.com/explore", { waitUntil: "domcontentloaded" });
    await xhsHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(await getDisplay(xhsHome, ".feeds-container"), "none");
    assert.equal(await getDisplay(xhsHome, ".sug-box"), "none");
    assert.equal(await getDisplay(xhsHome, ".badge-container .count"), "none");
    assert.equal(await getDisplay(xhsHome, ".download-app-banner"), "none");
    assert.equal(await xhsHome.locator("#search-input").getAttribute("placeholder"), "");

    // SPA navigation to search_result should immediately reveal .feeds-container
    await xhsHome.evaluate(() => {
      history.pushState({}, "", "/search_result?keyword=ai");
    });
    await xhsHome.waitForFunction(
      () =>
        document.documentElement.dataset.ffPage === "search" &&
        getComputedStyle(document.querySelector(".feeds-container")).display !== "none"
    );
    assert.equal(await getDisplay(xhsHome, ".sug-box"), "none");
    // Navigate back to /explore for global switch test below
    await xhsHome.evaluate(() => history.back());
    await xhsHome.waitForFunction(
      () =>
        document.documentElement.dataset.ffPage === "home" &&
        getComputedStyle(document.querySelector(".feeds-container")).display === "none"
    );
    console.log("PASS: Xiaohongshu explore feed hiding & SPA route-scoped search preservation");

    // X / Twitter home & search route safety
    const xHome = await context.newPage();
    await xHome.goto("https://x.com/home", { waitUntil: "domcontentloaded" });
    await xHome.waitForSelector('html[data-ff-active="true"]');
    assert.equal(
      await getDisplay(xHome, '[aria-label="Timeline: Your Home Timeline"]'),
      "none"
    );
    assert.equal(
      await getDisplay(xHome, '[data-testid="sidebarColumn"] aside[role="complementary"]'),
      "none"
    );
    assert.notEqual(
      await getDisplay(xHome, '[data-testid="sidebarColumn"] form[role="search"]'),
      "none"
    );
    assert.equal(
      await getDisplay(xHome, 'header[role="banner"] [data-testid="AppTabBar_Explore_Link"]'),
      "none"
    );
    assert.equal(await getDisplay(xHome, 'header[role="banner"] a[href*="grok"]'), "none");

    const xSearch = await context.newPage();
    await xSearch.goto("https://x.com/search?q=openai", { waitUntil: "domcontentloaded" });
    await xSearch.waitForSelector('html[data-ff-active="true"]');
    assert.notEqual(
      await getDisplay(xSearch, '[data-testid="primaryColumn"] section[role="region"]'),
      "none"
    );
    console.log("PASS: X / Twitter home feed, right sidebar (search preserved) & search route safety");

    // 4. Master Switch & Per-site Switch live restore across all 5 open tabs
    await popupPage.locator("#global-toggle").click({ force: true });
    await popupPage.waitForSelector("#paused-overlay:not([hidden])");

    await Promise.all([
      biliHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".bili-feed4-layout")).display !== "none"
      ),
      ytHome.waitForFunction(
        () =>
          getComputedStyle(
            document.querySelector('ytd-browse[page-subtype="home"] ytd-rich-grid-renderer')
          ).display !== "none"
      ),
      zhihuHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".Topstory-content")).display !== "none"
      ),
      xhsHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".feeds-container")).display !== "none"
      ),
      xHome.waitForFunction(
        () =>
          getComputedStyle(document.querySelector('[aria-label="Timeline: Your Home Timeline"]'))
            .display !== "none"
      ),
    ]);
    // Placeholder should also restore on Bilibili when disabled
    assert.equal(
      await biliHome.locator(".nav-search-input").getAttribute("placeholder"),
      "大家都在搜：某热点"
    );

    // Resume via overlay button
    await popupPage.locator("#resume-global-btn").click();
    await popupPage.locator("#paused-overlay").waitFor({ state: "hidden" });
    await Promise.all([
      biliHome.waitForFunction(
        () => getComputedStyle(document.querySelector(".bili-feed4-layout")).display === "none"
      ),
      xHome.waitForFunction(
        () =>
          getComputedStyle(document.querySelector('[aria-label="Timeline: Your Home Timeline"]'))
            .display === "none"
      ),
    ]);

    // Per-site toggle OFF for Zhihu only
    await popupPage.locator('.site-tab[data-site="zhihu"]').click();
    await popupPage.locator("#site-toggle").click({ force: true });
    await zhihuHome.waitForFunction(
      () => getComputedStyle(document.querySelector(".Topstory-content")).display !== "none"
    );
    assert.equal(await getDisplay(biliHome, ".bili-feed4-layout"), "none");
    console.log("PASS: Global Master Switch & Per-site Switch live restore/re-hide");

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
        bannerVisible: Boolean(document.getElementById("ff-clean-home-banner")),
      };
    });
    console.log("LIVE SMOKE Bilibili:", JSON.stringify(biliInfo));
    assert.equal(biliInfo.site, "bilibili");
    assert.equal(biliInfo.active, "true");
    assert.equal(biliInfo.hideHome, "true");
    assert.equal(biliInfo.bannerVisible, false);
    if (biliInfo.feedMatched) {
      assert.equal(biliInfo.feedDisplay, "none");
    }

    // 2. Live YouTube homepage
    const yt = await context.newPage();
    yt.on("pageerror", (e) => smokeErrors.push(`live-yt: ${e.message}`));
    try {
      await yt.goto("https://www.youtube.com/", {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      await yt.waitForSelector('html[data-ff-active="true"]', { state: "attached", timeout: 10000 });
      await yt.waitForTimeout(2500);
      const ytInfo = await yt.evaluate(() => {
        const grid = document.querySelector(
          'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer, ytd-browse[page-subtype="home"] #contents, div#home-page-skeleton'
        );
        const search = document.querySelector(
          'yt-searchbox input.ytSearchboxComponentInput, input#search, input[name="search_query"]'
        );
        const bodyRect = document.body ? document.body.getBoundingClientRect() : null;
        return {
          site: document.documentElement.dataset.ffSite,
          page: document.documentElement.dataset.ffPage,
          active: document.documentElement.getAttribute("data-ff-active"),
          preparing: document.documentElement.getAttribute("data-ff-preparing"),
          hideHome: document.documentElement.getAttribute("data-ff-hide-home_feed"),
          bodyHeight: bodyRect ? Math.round(bodyRect.height) : null,
          searchMatched: Boolean(search),
          searchDisplay: search ? getComputedStyle(search).display : null,
          gridMatched: Boolean(grid),
          gridDisplay: grid ? getComputedStyle(grid).display : null,
          bannerVisible: Boolean(document.getElementById("ff-clean-home-banner")),
        };
      });
      console.log("LIVE SMOKE YouTube:", JSON.stringify(ytInfo));
      assert.equal(ytInfo.site, "youtube");
      assert.equal(ytInfo.active, "true");
      assert.equal(ytInfo.hideHome, "true");
      if (ytInfo.gridMatched) {
        assert.equal(ytInfo.gridDisplay, "none");
      }
      if (ytInfo.searchMatched) {
        assert.notEqual(ytInfo.searchDisplay, "none");
      }
    } catch (netErr) {
      console.warn(`LIVE SMOKE YouTube warning: ${netErr.message}`);
      throw netErr;
    }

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
