# FeedFocus 专注流

一款专为 **Microsoft Edge / Chrome (Manifest V3)** 打造的跨平台模块化信息流屏蔽插件，支持按需启用/暂停站点、可折叠导航精细分组开关、跨平台关键词/正则卡片过滤与跨设备设置同步，覆盖 **Bilibili、YouTube、知乎、小红书、X (Twitter)** 五大平台。

---

## 一、参考插件原理拆解与本项目架构设计

本项目在设计与迭代过程中深入剖析了两个主流同类型 Chrome 扩展的底层源码实现：

### 1. Unhook (`khncfooichmfjbepaaaebmommgaepoid` v1.6.9)
- **HTML 根属性状态机 + 纯声明式 CSS**：在 `document_start` 阶段将开关挂载到 `document.documentElement`（`<html hide_feed="true" ...>`），样式表锚定在根属性选择器下，SPA 动态节点首次渲染即命中，零刷新实时生效，并同时覆盖桌面端（`ytd-*`）与移动端（`ytm-*`）。
- **页面交互与聚焦增强**：自动关闭播放器连续播放（Autoplay）、剥离网页 `<title>` 未读数字计数、支持首页重定向至订阅页，并优先使用 `chrome.storage.sync` 跨设备同步（失败自动降级 `storage.local`）。

### 2. BiliFocus (`gajajdkempljdpgemhemkbecmenphaff` v2.4.1)
- **Pre-paint 防闪屏门控 + BFCache 恢复**：在 `document_start` 给 `<html>` 打准备态属性并铺设明暗自适应底色，防止冷启动闪白；监听 `pageshow (event.persisted)` 在前进/后退缓存恢复时重新校准状态。
- **三模式隐藏与 DOM 保护**：
  - `display: none !important`：折叠信息流、侧边栏、评论区等空间；
  - `visibility: hidden !important; pointer-events: none !important;`：用于顶栏导航项与播放器片尾推荐，**保留布局占位**；片尾推荐隐藏时保留「取消连播」按钮与倒计时可见；
  - **占位防错位**：信息流广告卡与关键词屏蔽卡保留网格占位并覆以提示层，避免多列瀑布流错位。
- **高阶专注体验**：可折叠导航分组精细控制（如右上角导航逐项启停）、清爽搜索首页模式（居中搜索框）、关键词/正则卡片屏蔽、`/` 快捷键聚焦搜索框。

### 3. FeedFocus 融合架构（v1.1.0）
1. **同步 `localStorage` 快照 + 主题自适应 Pre-paint 门控 + BFCache 恢复**：首次访问通过 180ms 兜底门控防闪白；二次访问 `< 1ms` 同步写入 `<html data-ff-active="true" data-ff-hide-*="true">`，彻底消除闪烁。
2. **SPA 路由作用域隔离（`data-ff-page="home|live|red_video|search|watch|detail|explore|..."`）**：精准隔离首页、直播广场、搜索结果页与详情页，防止共用容器误伤。
3. **双层存储与实时广播**：`chrome.storage.local` + `chrome.storage.sync` 协同持久化（跨设备同步并自动兼容 `v1/v2 -> v3` 迁移），Popup 变更实时广播至所有匹配标签页，全部 `MutationObserver` 均按作用域隔离并采用 `rAF` 节流。

---

## 二、支持站点与可配置模块

| 站点 | 匹配域名 | 核心模块与精细分组开关（默认值） |
| --- | --- | --- |
| **Bilibili** | `*.bilibili.com` | **内容与推荐**：`home_feed` 首页推荐与分区（开）、`video_recom` 播放页推荐与片尾连播（开，自动保留「取消连播」按钮）、`comments` 评论区（关）、`search_recom` 热搜与占位词（开）、`nav_distractions` 左侧娱乐入口/首页下拉/动态红点（开）、`ads_promo` 广告横幅与网格占位屏蔽（开）<br>**顶栏右侧导航入口（可折叠）**：`nav_membership` 大会员（开）、`nav_messages` 消息（关）、`nav_dongtai` 动态（关）、`nav_favourites` 收藏（关）、`nav_history` 历史（关）、`nav_tougao` 创作中心与投稿（关） |
| **YouTube** | `*.youtube.com` | **信息流与播放**：`home_feed` 首页推荐流（开，兼容新旧桌面/移动端）、`video_sidebar` 右侧推荐栏（开）、`shorts` Shorts 全站屏蔽（开）、`endscreen_cards` 片尾推荐墙与卡片（开）、`comments` 评论区与直播聊天（关）、`explore_trending` 探索/流行与搜索货架（开）<br>**进阶专注与导航（可折叠）**：`disable_autoplay` 自动关闭连续播放（开）、`mix_promos` 合辑 Mix/周边/弹窗推广（开）、`notifications` 通知图标与标题未读数（关）、`redirect_home` 首页自动跳转订阅页（关） |
| **知乎** | `*.zhihu.com` | **信息流与干扰**：`home_feed` 首页推荐流（开）、`hot_list` 热榜入口/榜单/搜索页热榜（开）、`right_sidebar` 右侧边栏并居中主栏（开）、`search_discover` 搜索发现与热词占位（开）、`related_recommends` 底部相关推荐（开）、`ads_video` 信息流广告与视频专区（开）<br>**顶栏导航与通知（可折叠）**：`nav_zhida` 知乎直答（关）、`nav_vip_explore` 知学堂/会员/发现（关）、`notification_badge` 通知红点与标题未读数（关） |
| **小红书** | `*.xiaohongshu.com` | **信息流与搜索净化**：`clean_search_home` 清爽搜索首页（开，打开首页自动跳转官方 `/browser_extension` 极简搜索页并隐藏「大家都在搜」，点左上角 Logo 可回原首页）、`home_feed` 原首页发现瀑布流（开）、`live_feed` 直播广场 `/livelist` 与直播卡片（开）、`search_suggest` 猜你想搜/热搜榜/AI 搜索 `<textarea>` 引导词与空下拉面板（开，保留搜索历史）、`comments` 笔记评论区（关）、`notification_badge` 未读红点与标题计数（开）、`promos_floating` App 下载横幅/悬浮杂项/备案栏（开）<br>**左侧边栏入口（可折叠，按需逐项屏蔽）**：`side_diandian` 点点 AI + 问点点按钮（开）、`side_red` RED 视频入口与 `/red_video` 流（开）、`side_live` 直播入口（开）、`side_publish` 发布（关）、`side_notification` 通知（关）、`side_messages` 消息（关）、`side_profile` 我（关）、`side_more` 更多/关于我们（关） |
| **X / Twitter** | `*.x.com` / `*.twitter.com` | **时间线与信息流**：`home_feed` 首页时间线（开）、`for_you_tabs` 顶部「为你推荐」栏（关）、`right_sidebar` 右侧趋势与推荐关注（开，保留搜索框）、`explore_trends` 探索入口与趋势流（开）、`promoted_grok` 推广广告与 Grok/Premium（开）、`notification_badge` 未读角标与标题计数（关）<br>**左侧导航栏（可折叠）**：`nav_communities` 社群/Lists（关）、`nav_messages` 私信与消息抽屉（关） |

通用功能：
- **全局总开关 & 单站点开关**：一键暂停/恢复，工具栏图标同步切换彩色/灰阶与 `OFF` 角标。
- **跨平台关键词 / 正则卡片屏蔽**：Popup 顶部「词库」入口直接配置普通关键词或 `/regex/i` 规则，实时遮罩 5 平台命中卡片。
- **`/` 快捷键聚焦搜索框**（支持 `<input>` 与新版小红书 `<textarea>`）& **首页短暂提示（2秒自动消失，默认关）**。
- **明暗主题切换**：支持 `自动 / 浅色 / 深色`。

---

## 三、下载 Release 与本地安装（Microsoft Edge）

### 方式 A：下载 Release 并一键部署（推荐）
1. 前往 GitHub [Releases](https://github.com/Fisherder/feed-focus/releases) 下载最新 `feed-focus-v1.2.0.zip`（或克隆仓库后在本地执行 `./scripts/install-local.sh`）。
2. 将压缩包解压到固定目录（例如 `~/Applications/FeedFocus`，`install-local.sh` 会自动解压到该位置并打开 Edge 扩展页面）。
3. 打开 Microsoft Edge 访问 `edge://extensions/`，开启 **「开发人员模式」**。
4. 将解压后的目录拖入 `edge://extensions/` 页面，或点击 **「加载解压缩的扩展」** 选择该目录即可启用（升级时覆盖解压后点击扩展刷新按钮即可）。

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
├── background.js             # 双层存储初始化、配置迁移与工具栏图标/角标同步
├── shared/
│   └── sites-config.js       # 5 大站点元数据、分组配置、关键词规则解析与 SPA 路由分类器
├── content/
│   ├── preload.css           # document_start 声明式隐藏样式与防闪屏门控
│   └── content.js            # 属性状态机、缓存同步、占位词/标题净化、关键词过滤与平台增强
├── popup/
│   ├── popup.html            # 扩展控制面板界面（含可折叠分组与词库编辑器）
│   ├── popup.css             # 响应式浅/深色样式
│   └── popup.js              # 5 站点切换、分组开关、词库保存与实时广播
├── icons/                    # active 与 off 状态 PNG 图标（16/32/48/128）
├── scripts/
│   ├── generate-icons.py     # 纯标准库 PNG 图标生成器
│   ├── pack.sh               # 打包 .zip、.crx 与 SHA256SUMS.txt 脚本
│   └── install-local.sh      # macOS 一键部署到 ~/Applications/FeedFocus
└── tests/
    └── e2e.mjs               # Playwright 真实浏览器端到端与 B站/小红书/YouTube 实网冒烟测试
```

---

## 五、端到端实测验证

运行内置 Playwright 端到端测试（验证 Popup 控制台、折叠分组、词库规则过滤、5 大站点信息流与导航隐藏、小红书 AI 搜索与直播广场屏蔽、B 站片尾取消连播保留、YouTube 自动关闭连播、全局/单站点开关实时恢复，以及 Bilibili / 小红书 `/livelist` / YouTube 实网加载测试）：

```bash
NODE_PATH=/path/to/node_modules node tests/e2e.mjs
```

---

## License

MIT
