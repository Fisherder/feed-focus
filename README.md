# FeedFocus 专注流

一款专为 **Microsoft Edge / Chrome (Manifest V3)** 打造的跨平台模块化信息流屏蔽插件，支持按需启用/暂停站点，以及精细化开关 **Bilibili、YouTube、知乎、小红书、X (Twitter)** 各自的信息流与干扰模块。

---

## 一、参考插件原理拆解与本项目架构设计

本项目在设计前深入剖析了两个主流同类型 Chrome 扩展的底层实现：

### 1. Unhook (`khncfooichmfjbepaaaebmommgaepoid` v1.6.9)
- **HTML 根属性状态机**：在 `document_start` 阶段注入 `js/content.js`，读取 `chrome.storage` 中的布尔开关状态（`yt_on`、`hide_feed`、`hide_sidebar`、`hide_shorts`、`hide_comments` 等），直接挂载到 `document.documentElement`（即 `<html hide_feed="true" ...>`）。
- **纯声明式 CSS 引擎**：`css/content.css` 将所有规则锚定在根属性选择器下，例如：
  ```css
  html[hide_feed=true] ytd-browse[page-subtype=home] .ytd-rich-grid-renderer { display: none !important; }
  ```
  SPA 页面动态插入节点时，浏览器样式引擎在首次渲染前即命中该规则，**无需轮询 DOM 节点**；在 Popup 修改设置时，通过 `chrome.storage.onChanged` 修改 `<html>` 属性，即可零刷新实时显隐。
- **总开关与图标反馈**：`js/background.js` 监听 `yt_on` 切换，关闭时移除所有 `hide_*` 属性并切换灰色图标。

### 2. BiliFocus (`gajajdkempljdpgemhemkbecmenphaff` v2.4.1)
- **Pre-paint 防闪屏门控**：`content/preload.css` + `content/bootstrap.js` 在 `document_start` 阶段先给 `<html>` 打上 `data-bili-focus-preparing` 属性使 `body` 暂隐（带超时兜底），待异步 `chrome.storage.local.get` 读取完毕并注入样式后，再通过 `requestAnimationFrame` 恢复页面绘制。
- **双模式隐藏策略**：`content/main.js` 严格区分两类隐藏手段：
  - `display: none !important`：用于首页推荐流、侧边栏、评论区、广告等，彻底折叠空间；
  - `visibility: hidden !important; pointer-events: none !important;`：用于顶栏局部导航图标与播放器片尾推荐，**保留布局占位**，避免搜索框或按钮位置发生跳动。
- **JS 辅助净化**：通过 `MutationObserver` 清除搜索框诱导 `placeholder`/`title` 并在关闭选项时恢复原值；监听 `/` 快捷键直达搜索框。

### 3. FeedFocus 融合架构
结合上述两款插件的优势，FeedFocus 采用以下统一架构：
1. **同步 `localStorage` 快照 + 冷启动 Pre-paint 门控**：首次访问站点使用 150ms 兜底防闪屏门控；二次访问通过同步缓存 `< 1ms` 写入 `<html data-ff-active="true" data-ff-hide-*="true">`，彻底消除闪烁。
2. **SPA 路由作用域隔离（`data-ff-page="home|search|watch|detail|explore"`）**：利用 `window.navigation`、`popstate`、`yt-navigate-finish` 与轻量 URL 变化检测，将首页信息流规则精准限定在首页/发现页，确保小红书 `/search_result`、知乎 `/question/`、X `/search` 等页共用同类名容器时完全不受影响。
3. **双通道实时响应**：Popup 更改设置时同时写入 `chrome.storage.local` 并向目标标签页推送 `FF_SETTINGS_UPDATED` 消息，支持零刷新瞬时开启/恢复。

---

## 二、支持站点与可配置模块

| 站点 | 匹配域名 | 支持开关的模块（默认值） |
| --- | --- | --- |
| **Bilibili** | `*.bilibili.com` | `home_feed` 首页推荐流与分区栏（开）、`video_recom` 播放页推荐与片尾连播（开）、`comments` 评论区（关）、`search_recom` 热搜榜单与搜索词提示（开）、`nav_distractions` 顶栏娱乐入口与动态红点（开）、`ads_promo` 推广卡片与游戏广告（开） |
| **YouTube** | `*.youtube.com` | `home_feed` 首页推荐视频流（开）、`video_sidebar` 播放页右侧推荐栏（开）、`shorts` Shorts 短视频全站屏蔽（开）、`endscreen_cards` 片尾推荐墙与悬浮卡片（开）、`comments` 评论区与直播聊天室（关）、`explore_trending` 探索/时下流行与搜索推荐块（开） |
| **知乎** | `*.zhihu.com` | `home_feed` 首页推荐与关注信息流（开）、`hot_list` 知乎热榜入口与榜单（开）、`right_sidebar` 右侧边栏与杂项卡片（开）、`search_discover` 搜索发现与热搜诱导词（开）、`related_recommends` 问答与文章底部相关推荐（开）、`ads_video` 信息流广告与视频专区（开） |
| **小红书** | `*.xiaohongshu.com` | `home_feed` 首页发现与推荐瀑布流（开）、`search_suggest` 猜你想搜与热搜推荐（开）、`comments` 笔记详情评论区（关）、`notification_badge` 通知数字小红点（开）、`promos_floating` App 下载横幅与悬浮杂项（开） |
| **X / Twitter** | `*.x.com` / `*.twitter.com` | `home_feed` 首页时间线信息流（开）、`for_you_tabs` 主页顶部「为你推荐」切换栏（关）、`right_sidebar` 右侧趋势榜与推荐关注（开）、`explore_trends` 探索页趋势流与入口（开）、`promoted_grok` 推广广告与 Grok/Premium（开）、`notification_badge` 导航栏未读消息角标（关） |

通用功能：
- **全局总开关**：一键暂停/恢复所有站点的屏蔽，工具栏图标同步切换彩色/灰阶与 `OFF` 角标。
- **按站点独立开关 & 模块批量操作**：每个站点可独立启停，并支持「全选」「全不选」「恢复默认」。
- **`/` 快捷键聚焦搜索框** & **首页专注提示横幅**（均可在面板底部按需关闭）。
- **明暗主题切换**：支持 `自动 / 浅色 / 深色`。

---

## 三、下载 Release 与本地安装（Microsoft Edge）

### 方式 A：下载 Release 并一键部署（推荐）
1. 前往 GitHub [Releases](https://github.com/Fisherder/feed-focus/releases) 下载 `feed-focus-v1.0.0.zip`（或克隆仓库后在本地执行 `./scripts/install-local.sh`）。
2. 将压缩包解压到固定目录（例如 `~/Applications/FeedFocus`，`install-local.sh` 会自动解压到该位置并打开 Edge 扩展页面）。
3. 打开 Microsoft Edge 访问 `edge://extensions/`，开启 **「开发人员模式」**。
4. 将解压后的目录拖入 `edge://extensions/` 页面，或点击 **「加载解压缩的扩展」** 选择该目录即可启用。

### 方式 B：直接从源码目录加载
1. 克隆本仓库到本地。
2. 在 Edge 中打开 `edge://extensions/` 并开启 **「开发人员模式」**。
3. 点击 **「加载解压缩的扩展」**，选择仓库根目录（包含 `manifest.json`）。

打包 Release 产物（`.zip` + `.crx` + `SHA256SUMS.txt`）：
```bash
./scripts/pack.sh
```

一键安装到 `~/Applications/FeedFocus` 并唤起 Edge 扩展页（macOS）：
```bash
./scripts/install-local.sh
```

---

## 四、项目结构

```text
feed-focus/
├── manifest.json             # MV3 清单（最小权限 storage + tabs）
├── background.js             # 初始化默认配置与工具栏图标/角标同步
├── shared/
│   └── sites-config.js       # 5 大站点元数据、默认规则与 SPA 路由分类器
├── content/
│   ├── preload.css           # document_start 声明式隐藏样式与防闪屏门控
│   └── content.js            # 属性状态机、缓存同步、占位词清理与 / 快捷键
├── popup/
│   ├── popup.html            # 扩展控制面板界面
│   ├── popup.css             # 响应式浅/深色样式
│   └── popup.js              # 5 站点切换、模块开关与实时同步控制
├── icons/                    # active 与 off 状态 PNG 图标（16/32/48/128）
├── scripts/
│   ├── generate-icons.py     # 纯标准库 PNG 图标生成器
│   ├── pack.sh               # 打包 .zip、.crx 与 SHA256SUMS.txt 脚本
│   └── install-local.sh      # macOS 一键部署到 ~/Applications/FeedFocus
└── tests/
    └── e2e.mjs               # Playwright 真实浏览器端到端与实网冒烟测试
```

---

## 五、端到端实测验证

运行内置 Playwright 端到端测试（验证 Popup 控制台、5 大站点信息流隐藏、SPA 路由作用域隔离、占位词清除/恢复、`/` 快捷键、全局/单站点开关实时恢复，以及 Bilibili / YouTube 实网加载测试）：

```bash
NODE_PATH=/path/to/node_modules node tests/e2e.mjs
```

---

## License

MIT
