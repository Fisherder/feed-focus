<div align="center">

<img src="./icons/icon-128.png" width="76" height="76" alt="FeedFocus Logo" />

# FeedFocus · 专注流

**零闪屏、模块化跨平台信息流屏蔽浏览器扩展（Manifest V3）**

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-2563eb?style=for-the-badge)](./manifest.json)
[![Browsers](https://img.shields.io/badge/Edge%20%7C%20Chrome-Chromium-0f172a?style=for-the-badge)](https://github.com/Fisherder/feed-focus/releases)
[![Zero Deps](https://img.shields.io/badge/Runtime-Zero%20Dependencies-10b981?style=for-the-badge)](#核心架构与工程亮点)
[![License](https://img.shields.io/badge/License-MIT-64748b?style=for-the-badge)](./LICENSE)

[界面预览](#界面预览) · [核心架构](#核心架构与工程亮点) · [支持站点](#支持站点与模块化开关) · [快速安装](#快速安装) · [端到端测试](#端到端测试)

</div>

---

## 简介

**FeedFocus（专注流）** 是一款面向 **Microsoft Edge / Google Chrome** 的轻量级专注插件，覆盖 **Bilibili、YouTube、知乎、小红书、X (Twitter)** 五大高频内容平台。

通过**网络层零跳屏重定向（`declarativeNetRequest`）**、**`<1ms` 同步缓存快照 + 原生色防闪屏门控**与**纯声明式 HTML 属性状态机**，按需屏蔽算法推荐流、短视频、直播、热搜与顶栏/侧栏干扰，帮助你把内容网站还原为主动检索工具。

---

## 界面预览

<table>
  <tr>
    <td align="center" width="26%">
      <img src="./docs/screenshots/popup-bilibili.webp" alt="B站模块化控制弹窗" width="230" />
      <br /><sub><b>Bilibili · 模块开关与折叠导航分组</b></sub>
    </td>
    <td align="center" width="26%">
      <img src="./docs/screenshots/popup-xiaohongshu.webp" alt="小红书清爽搜索模式弹窗" width="230" />
      <br /><sub><b>小红书 · 侧栏精细控制与清爽搜索模式</b></sub>
    </td>
    <td align="center" width="48%">
      <img src="./docs/screenshots/settings-page.webp" alt="独立双栏设置页" width="460" />
      <br /><sub><b>独立设置页 · 全局开关、明暗主题、站点管理与 JSON 导入导出</b></sub>
    </td>
  </tr>
</table>

---

## 核心架构与工程亮点

```mermaid
flowchart LR
    subgraph Network["1. 网络层零跳屏拦截 (background.js)"]
        DNR["declarativeNetRequest 动态规则<br/>0ms 拦截 main_frame 重定向<br/>(小红书清爽搜索 / YouTube 订阅页)"]
    end

    subgraph Prepaint["2. document_start 零闪屏门控 (content/)"]
        SNAP["同步读取 localStorage 快照 (<1ms)<br/>挂载 <html data-ff-active data-ff-hide-*>"]
        CSS["preload.css 纯声明式规则<br/>站点原生亮/暗底色防闪白"]
    end

    subgraph Runtime["3. SPA 路由隔离与轻量监听"]
        ROUTE["SPA 路由分类器<br/>data-ff-page=home|watch|search|live..."]
        OBS["作用域隔离 MutationObserver<br/>rAF 节流 + BFCache pageshow 恢复"]
    end

    subgraph Sync["4. 双层持久化与跨端同步"]
        UI["极简 Popup + 独立 Settings 页"]
        STORE["chrome.storage.sync + local<br/>自动迁移 + 全标签页实时广播"]
    end

    DNR --> SNAP --> CSS --> ROUTE --> OBS
    UI <--> STORE <--> DNR
    STORE --> SNAP
```

### 关键工程设计

1. **网络层 0ms 零跳屏重定向（`declarativeNetRequest`）**
   - 小红书「清爽搜索模式」与 YouTube「首页跳订阅」直接由 Chromium 网络层动态规则拦截 `main_frame` 请求，在不下载、不渲染中间页的前提下直达目标页；站内 SPA 路由切换则由 `window.navigation` 同步接管，彻底消除闪屏与页面跳变。
2. **`<1ms` 同步快照 + 站点原生色防闪屏门控 + BFCache 恢复**
   - 异步 `chrome.storage` 必然晚于首帧绘制。FeedFocus 在 `document_start` 先同步读取同源 `localStorage` 快照写入 `<html data-ff-*>` 状态机，配合各站点原生亮/暗背景色底图与 `pageshow (event.persisted)` BFCache 校准，实现冷启动、刷新和前进/后退全链路零闪烁。
3. **三模式 DOM 隐藏与几何防错位保护**
   - `display: none` 折叠推荐流、侧栏与热榜；
   - `visibility: hidden; pointer-events: none` 用于顶栏导航项与播放页片尾推荐，保留原有布局结构不塌陷（B 站片尾隐藏时自动保留「取消连播」与倒计时）；
   - 瀑布流广告卡与小红书直播卡保留几何占位，避免多列瀑布流重排跳动。
4. **SPA 路由作用域隔离 & 极简交互分层**
   - 通过 `data-ff-page="home|live|red_video|clean_search|search|watch|detail|explore"` 严格隔离不同页面容器，防止共用 DOM 选择器误伤搜索结果与详情页；
   - Popup 保持极简单手操作（站点切换、单行圆形勾选、折叠次级分组、`⋯` 批量操作），将全局总开关、主题、快捷键、单站点启停与 JSON 导入导出独立收敛至 `settings/index.html`。

---

## 支持站点与模块化开关

| 站点 | 匹配域名 | 核心屏蔽能力（默认策略） | 进阶 / 折叠分组 |
| --- | --- | --- | --- |
| **Bilibili** | `*.bilibili.com` | 首页推荐与分区、播放页推荐与片尾连播（保留取消连播）、热搜词与占位、左侧娱乐/红点、广告推广 | 顶栏右侧 6 项入口逐项启停（大会员、消息、动态、收藏、历史、投稿） |
| **YouTube** | `*.youtube.com` | 首页推荐流（桌面 + 移动）、右侧推荐栏、Shorts 全站屏蔽、片尾推荐墙、探索与搜索货架 | 自动关闭 Autoplay、屏蔽 Mix/推广、隐藏通知未读数、首页自动跳订阅页（DNR） |
| **知乎** | `*.zhihu.com` | 首页推荐流、热榜与搜索热榜、右侧栏（并自动居中主栏）、搜索发现、底部相关推荐、广告/视频 | 顶栏「知乎直答」、知学堂/会员/发现、通知红点与标题未读数 |
| **小红书** | `*.xiaohongshu.com` | **清爽搜索首页**（DNR 0ms 直达极简搜索页）、原首页瀑布流、直播广场 `/livelist`、热搜与 AI 搜索引导词、红点与推广横幅 | 左侧边栏 8 项入口逐项控制（点点 AI、RED 视频、直播、发布、通知、消息、我、更多） |
| **X / Twitter** | `*.x.com` / `*.twitter.com` | 首页时间线、右侧趋势与推荐关注（保留搜索框）、探索流、推广广告与 Grok/Premium | 顶部「为你推荐」栏、未读角标、社群/Lists、私信抽屉 |

> 独立设置页支持：**全局总开关**、**跟随系统 / 浅色 / 深色主题**、**`/` 快捷键聚焦搜索框**、**单站点暂停/恢复默认**，以及 **JSON 备份导入导出 + 跨设备自动同步**。

---

## 快速安装

### 方式一：加载源码目录（Edge / Chrome 通用）
1. 克隆本仓库：
   ```bash
   git clone https://github.com/Fisherder/feed-focus.git
   ```
2. 在浏览器打开 `edge://extensions/` 或 `chrome://extensions/`，开启右上角 **「开发人员模式」**；
3. 点击 **「加载解压缩的扩展」**，选择本仓库根目录（包含 `manifest.json`）。

### 方式二：macOS 一键打包安装
```bash
./scripts/pack.sh && ./scripts/install-local.sh
```
也可直接前往 [GitHub Releases](https://github.com/Fisherder/feed-focus/releases) 下载 `.zip` / `.crx` 发布包。

---

## 项目结构

```text
feed-focus/
├── manifest.json             # Manifest V3 清单（storage + tabs + declarativeNetRequest）
├── background.js             # 双层存储初始化、DNR 零跳屏动态规则与图标状态同步
├── shared/
│   └── sites-config.js       # 5 大站点元数据、模块化分组配置与 SPA 路由分类器
├── content/
│   ├── preload.css           # document_start 纯声明式隐藏样式与原生色防闪屏门控
│   └── content.js            # 属性状态机、localStorage 同步快照、标题/占位净化与 BFCache 恢复
├── popup/                    # 极简扩展弹窗（5 站点切换、折叠分组与快捷操作）
├── settings/                 # 独立双栏设置页（常规、站点管理、JSON 导入/导出）
├── icons/                    # Active / Paused 状态多尺寸图标（16/32/48/128）
├── scripts/                  # 图标生成、.zip/.crx 打包与 macOS 本地部署脚本
└── tests/
    └── e2e.mjs               # Playwright 真实浏览器端到端与实网冒烟测试
```

---

## 端到端测试

仓库内置 Playwright 端到端测试，覆盖 Popup 交互、折叠分组、5 大站点信息流与导航隐藏、DNR 零跳屏重定向、小红书直播广场与 AI 搜索入口屏蔽、B 站取消连播保留、YouTube 自动关闭连播以及全局/单站点即时恢复：

```bash
NODE_PATH=/path/to/node_modules node tests/e2e.mjs
```

---

## 致谢与许可

- 架构设计参考并融合了 [Unhook](https://chromewebstore.google.com/detail/unhook-remove-youtube-rec/khncfooichmfjbepaaaebmommgaepoid)（HTML 根属性状态机 + 纯声明式 CSS）与 [BiliFocus](https://chromewebstore.google.com/detail/bilifocus/gajajdkempljdpgemhemkbecmenphaff)（Pre-paint 防闪屏门控 + 三模式 DOM 隐藏）的核心思路，并扩展至五大平台与 Chromium 网络层 DNR 重定向。
- 本项目采用 **MIT** 许可证，详见 [LICENSE](./LICENSE)。
