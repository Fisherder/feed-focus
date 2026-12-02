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

### 3. FeedFocus 融合架构
1. **网络层零跳屏重定向（`declarativeNetRequest`）+ 同步 `localStorage` 快照 + 站点原生色防闪屏门控**：
   - 小红书「清爽搜索模式」与 YouTube「首页跳订阅」直接由 Chromium 网络层 `declarativeNetRequest` 动态规则拦截 `main_frame` 请求（0ms 直达目标页，不请求、不渲染中间页，彻底消除闪屏与页面跳变）；同时通过 `window.navigation` 同步拦截站内 SPA 路由切换。
   - 按各站点原生亮/暗背景色定制首帧底色，支持跨版本缓存无缝升级与 BFCache 无闪烁恢复，并对小红书绝对定位瀑布流卡片保持几何尺寸防重排跳动。
2. **多维深度内容与 B 站元数据过滤引擎（参考 `tjxwork` v1.5.0）**：
   - **5 平台通用免 API 规则**：按标题/正文关键词或正则、按 UP主/作者/UID/`@handle`、创作者白名单（最高优先级免屏蔽）、最短/最长视频时长、最低播放/点赞数过滤，以及热搜单项过滤与收藏夹/历史记录/个人空间自动保护。
   - **Bilibili 深度专属规则（严格按需请求 + 会话缓存 + 限流防风控）**：非投稿视频杂项清理（课堂、赛事、带货、搜索页直播卡及首页网格对齐修正）、充电专属视频、竖屏视频、高「收藏/投币比」防刷数据过滤、最低点赞率/投币率、视频分区、视频单标签与引战「双重标签（`A|B`）」组合屏蔽、UP主等级/粉丝/简介过滤、精选评论与置顶评论过滤。
   - **灵活展示与隐私体验**：支持「保留占位遮罩（防跳屏）」与「直接隐藏卡片」双模式、「遮罩仅显示规则类型（隐藏命中词）」、弹窗 `⋯` 菜单「一键临时透视已屏蔽卡片」、设置页「打码隐藏屏蔽词」，并支持直接兼容导入 `tjxwork` 油猴脚本导出的 JSON 配置。
3. **极简弹窗 + 独立设置页分离**：扩展弹窗保持 BiliFocus 级极简布局，高阶过滤规则与全局/单站点管理统一收纳于独立设置页（`settings/index.html`）。

---

## 二、支持站点与可配置模块

| 站点 | 匹配域名 | 核心模块与精细分组开关（默认值） |
| --- | --- | --- |
| **Bilibili** | `*.bilibili.com` | **内容与推荐**：`home_feed` 首页推荐与分区（开）、`video_recom` 播放页推荐与片尾连播（开，自动保留「取消连播」按钮）、`comments` 评论区（关）、`search_recom` 热搜与占位词（开）、`nav_distractions` 左侧娱乐入口/首页下拉/动态红点（开）、`ads_promo` 广告横幅与网格占位屏蔽（开）<br>**顶栏右侧导航入口（可折叠）**：`nav_membership` 大会员（开）、`nav_messages` 消息（关）、`nav_dongtai` 动态（关）、`nav_favourites` 收藏（关）、`nav_history` 历史（关）、`nav_tougao` 创作中心与投稿（关） |
| **YouTube** | `*.youtube.com` | **信息流与播放**：`home_feed` 首页推荐流（开，兼容新旧桌面/移动端）、`video_sidebar` 右侧推荐栏（开）、`shorts` Shorts 全站屏蔽（开）、`endscreen_cards` 片尾推荐墙与卡片（开）、`comments` 评论区与直播聊天（关）、`explore_trending` 探索/流行与搜索货架（开）<br>**进阶专注与导航（可折叠）**：`disable_autoplay` 自动关闭连续播放（开）、`mix_promos` 合辑 Mix/周边/弹窗推广（开）、`notifications` 通知图标与标题未读数（关）、`redirect_home` 首页自动跳转订阅页（关） |
| **知乎** | `*.zhihu.com` | **信息流与干扰**：`home_feed` 首页推荐流（开）、`hot_list` 热榜入口/榜单/搜索页热榜（开）、`right_sidebar` 右侧边栏并居中主栏（开）、`search_discover` 搜索发现与热词占位（开）、`related_recommends` 底部相关推荐（开）、`ads_video` 信息流广告与视频专区（开）<br>**顶栏导航与通知（可折叠）**：`nav_zhida` 知乎直答（关）、`nav_vip_explore` 知学堂/会员/发现（关）、`notification_badge` 通知红点与标题未读数（关） |
| **小红书** | `*.xiaohongshu.com` | **信息流与搜索净化**：`clean_search_home` 清爽搜索首页（开，打开首页自动跳转官方 `/browser_extension` 极简搜索页并隐藏「大家都在搜」，点左上角 Logo 可回原首页）、`home_feed` 原首页发现瀑布流（开）、`live_feed` 直播广场 `/livelist` 与直播卡片（开）、`search_suggest` 猜你想搜/热搜榜/AI 搜索 `<textarea>` 引导词与空下拉面板（开，保留搜索历史）、`comments` 笔记评论区（关）、`notification_badge` 未读红点与标题计数（开）、`promos_floating` App 下载横幅/悬浮杂项/备案栏（开）<br>**左侧边栏入口（可折叠，按需逐项屏蔽）**：`side_diandian` 点点 AI + 问点点按钮（开）、`side_red` RED 视频入口与 `/red_video` 流（开）、`side_live` 直播入口（开）、`side_publish` 发布（关）、`side_notification` 通知（关）、`side_messages` 消息（关）、`side_profile` 我（关）、`side_more` 更多/关于我们（关） |
| **X / Twitter** | `*.x.com` / `*.twitter.com` | **时间线与信息流**：`home_feed` 首页时间线（开）、`for_you_tabs` 顶部「为你推荐」栏（关）、`right_sidebar` 右侧趋势与推荐关注（开，保留搜索框）、`explore_trends` 探索入口与趋势流（开）、`promoted_grok` 推广广告与 Grok/Premium（开）、`notification_badge` 未读角标与标题计数（关）<br>**左侧导航栏（可折叠）**：`nav_communities` 社群/Lists（关）、`nav_messages` 私信与消息抽屉（关） |

独立设置页功能（点击弹窗右上角齿轮图标进入）：
- **常规**：全局屏蔽总开关（暂停时弹窗顶部会出现轻量「恢复」提示条）、外观主题切换（`跟随系统 / 浅色 / 深色`）、`/` 快捷键聚焦搜索框、进入首页 2 秒短暂提示（默认关）。
- **站点管理**：按站点单独暂停或启用屏蔽，支持单站点或全部恢复默认。
- **内容深度过滤**：跨平台标题/作者/白名单/时长/播放量过滤 + B站标签/双重标签（`A|B`）/分区/充电/竖屏/收藏投币比/UP主等级粉丝简介/精选及置顶评论过滤；支持占位遮罩/直接隐藏切换、遮罩隐藏命中词与设置页屏蔽词打码。
- **数据与关于**：一键导出 / 导入 JSON 配置备份（自动兼容导入 `tjxwork` 油猴屏蔽脚本 JSON 配置），并在同账号设备间同步。

---

## 三、本地安装与测试（Microsoft Edge）

### 方式 A：直接从源码目录加载（开发调试推荐）
1. 克隆本仓库到本地。
2. 在 Edge 中打开 `edge://extensions/` 并开启 **「开发人员模式」**。
3. 点击 **「加载解压缩的扩展」**，选择仓库根目录（包含 `manifest.json`）。

### 方式 B：一键部署到固定目录（macOS）
1. 执行打包并安装到 `~/Applications/FeedFocus`（会自动打开 Edge 扩展页面）：
```bash
./scripts/pack.sh && ./scripts/install-local.sh
```
2. 将 `~/Applications/FeedFocus` 拖入 `edge://extensions/` 页面即可（升级时重新运行脚本并在扩展页点击刷新按钮）。
3. 也可从 GitHub [Releases](https://github.com/Fisherder/feed-focus/releases) 下载已发布的正式版本。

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
│   ├── popup.html            # 极简扩展弹窗界面（参考 BiliFocus 布局）
│   ├── popup.css             # 响应式浅/深色样式
│   └── popup.js              # 5 站点切换、折叠分组、⋯ 快捷菜单与特色模式开关
├── settings/
│   ├── index.html            # 独立设置页（常规、站点管理、关键词屏蔽、导入/导出）
│   ├── settings.css          # 双栏设置页样式（支持自动/浅色/深色主题）
│   └── settings.js           # 设置自动保存、实时广播与配置导入导出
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
