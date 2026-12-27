# Rolithax Launcher 官网

Vue 3 官网，提供 Android、Windows 和 Linux 下载。首页可以切换 Android 实机截图、查看四种面板的连接方式，或在 Schema 示例里暂停和继续 Chunky 任务。示例仅在浏览器里切换状态，不会连接真实服务器。

顶栏和页脚都提供 QQ 群入口。群名「Rolithax开发加beta群」和群号 `879067574` 统一在 `src/links.js` 维护。剪贴板不可用时，页面会选中群号供手动复制。关闭 JavaScript 仍能从页脚找到群号。

首页按屏幕宽度和像素密度选择浮岛插画，优先使用 AVIF，保留 WebP 回退。连接图标来自客户端的 `windows/Assets/Providers`，图标和 Android 截图使用适配显示尺寸的 WebP。示例数据来自[官方 Chunky 面板](https://github.com/WLudy1012/rolithax-schema-plugins/tree/main/plugins/chunky)。西文字体 Space Grotesk 随站点提供，许可证见 `public/assets/space-grotesk-license.txt`。

生产构建把主题初始化脚本和样式写入预渲染 HTML。首页先显示内置发布快照，页面加载后再同步版本。下载页保持即时刷新和浏览器直连测速。

首页的方块动画在首屏插图加载完成或失败时淡出，不等待版本同步。慢网下最多显示约 2.5 秒。滚动、点击或按键可立即跳过。关闭 JavaScript、偏好减少动态效果或直达页面锚点时跳过动画。

## 本地开发

需要 Node.js 22.18+ 或 24.12+。

```sh
npm ci
npm run dev
npm test
npm run dev:worker
```

`npm test` 先构建并预渲染页面，再验证产物和发布接口。只构建时运行 `npm run build`。

`dev` 用于 Vue 页面开发。`dev:worker` 在构建后启动本地 Cloudflare Pages 运行时，验证静态页面、重定向和两个发布接口。`npm run preview` 可查看构建时生成的静态 HTML，但不模拟 Pages 路由与接口。

## 渲染与搜索引擎

采用构建时预渲染（SSG）。`scripts/build.mjs` 构建浏览器资源后，在构建进程中调用 `server/render.js` 的 Vue `renderToString`，生成完整的 `index.html`、`download.html` 与兼容旧地址的 `mobile.html`。渲染器只在构建时使用，不输出到发布目录。

Googlebot、Bingbot 和普通访客读取相同的静态 HTML；不检测 User-Agent，不在请求时渲染。浏览器随后使用同一组件树完成 hydration，保留交互、动画和下载信息更新。首页和下载页响应带有 `X-Rolithax-Render: prerender`；`pages.dev` 域名通过 `_headers` 设置 `noindex`。

旧的 `/index.html`、`/mobile`、`/mobile.html` 重定向至 `/`，`/download.html` 和 `/download/` 重定向至 `/download`。提供 canonical、Open Graph、robots.txt 和 sitemap.xml。未知地址返回 404。

测试检查完整静态 HTML、canonical、浏览器资源、Functions 路由范围、旧链接、预览 noindex、404 以及 API 的 GET / HEAD / 方法限制。搜索引擎是否收录仍由搜索服务决定。

Google Search Console 的站点验证文件为 `public/google308c54d9be376f92.html`，发布后位于 `/google308c54d9be376f92.html`。该文件需要长期保留，后续改版、构建和清理时不要删除、改名或修改内容；Vite 会将其原样复制到发布目录。`_redirects` 中对应的 200 内部重写规则也需保留，确保原始 `.html` 地址直接返回验证内容，不被 Pages 跳转到无后缀地址。

## 下载数据

静态 HTML 使用已核对的发布快照。首页和下载页分别从 GitHub 与 CNB 选出最新的稳定版和 Beta，按版本号逐段比较。只有 Beta 版本更高时才显示测试版入口。同一版本正式发布后，旧的 `/download?channel=beta` 链接会自动切回稳定版，保留其他参数和平台锚点。下次发布更高版本的 Beta 后，页面同步时会恢复入口。

首页通过同源接口同步版本。首页和下载页会先显示已取回的新稳定版，两个稳定版来源返回或超时后再展示新 Beta，避免慢速 Beta 源拖延稳定版更新。下载页由访客浏览器直接预取 CNB 和 GitHub 对应版本的 `SHA256SUMS.txt`，每次请求使用独立查询参数。每个来源最多请求两次，每次超时 5 秒。页面显示成功请求的平均耗时，包含重定向和小文件传输，不能据此推算安装包下载带宽。

自动选择时优先使用较新的版本。同版时优先使用本机响应较快的来源，也可以手动切换。浏览器不支持预取、禁用预取或请求失败时，未获得有效样本的来源显示“未测得”。同版且两边都未测得时默认使用 GitHub。Cloudflare 的 `?probe=1&tag=...` 仅用于诊断边缘节点，不参与网页测速或选源。

缺少附件时会尝试从同一渠道的另一来源补齐，跳过已被稳定版取代的 Beta 包。下载前可核对来源、版本和 SHA-256。

`server/release-feed.js` 为两个 Pages Functions 提供公共逻辑。CNB 默认走 `/api/releases/cnb`。下载页查询 GitHub 稳定版时优先直连，限流或请求失败时尝试 `/api/releases/github`。查询 Beta 时先读同源的单个版本记录，失败后才从浏览器读取 GitHub 的完整发布列表。如果边缘节点也无法读取 GitHub API，函数会从项目的 `releases.atom` 选择对应渠道的标签，读取该版本的 `SHA256SUMS.txt`。只在标签、文件名和摘要都相同时复用快照中的文件大小。加上 `?channel=beta` 可获取测试版。两个接口只读固定仓库的公开发布数据，支持 GET 和 HEAD，按来源、渠道缓存 180 秒；`?refresh=1` 跳过 Function 缓存，页面“重新同步”同时使用 `cache: no-store` 绕过浏览器缓存。接口不可用时保留页面中的发布快照。

## 部署（阿里云 ESA Functions & Pages，2026-12-26 起）

正式域名：[rolithax.wludy.xyz](https://rolithax.wludy.xyz)。

- **Pages 项目**：`rolithaxlauncher-website`（阿里云 ESA「函数和 Pages」，GitHub 集成监听本仓库 `main`，`npm install` + `npm run build`，Node 26.x；已绑定自定义域名 `rolithax.wludy.xyz`）。
- **项目配置 `esa.jsonc`**：`entry: "./server/esa-entry.bundle.js"`、`assets.directory: "./dist"`、`htmlHandling: "autoTrailingSlash"`、`installCommand: "npm install"`、`buildCommand: "npm run build"`；`edgeFunctionFirst` 为路径数组（`/api/releases/*`、`/index.html`、`/mobile`、`/mobile.html`、`/download.html`、`/download/`、`/google308c54d9be376f92(.html)`）。其余路径由 ESA Pages 直接分发静态资源。
- **边缘函数入口**：`server/esa-entry.mjs`（由 `scripts/build-esa.mjs` 用 esbuild 打成自包含的 `server/esa-entry.bundle.js`，并把 `dist/404.html` 生成为 `server/esa-404.generated.js`；`npm run build` 会自动生成）：
  - `/api/releases/cnb`、`/api/releases/github` 复用 `server/release-feed.js`（与原 Pages Functions 同一逻辑；180 秒内存缓存、`?refresh=1`、`?probe=1&tag=…`、GET/HEAD、POST 405）。
  - 旧地址保持 308 重定向并保留 query：`/index.html` `/mobile` `/mobile.html` → `/`；`/download.html` `/download/` → `/download`；`/google308c54d9be376f92(.html)` 两个地址 200（内嵌验证内容）。
  - 注意：实测 ESA Pages 边缘函数的 `env` 只有 `waitUntil`，**没有 `env.Assets`**；因此函数不读取静态资源（`edgeFunctionFirst: true` + `env.Assets.fetch` 的方案会报 599 `JsExecutionError`，已弃用）。静态未命中由 Pages 默认 `404.html` 处理；函数只对命中上述路径的请求返回 404 页面/`no-store`。
- **响应头**：ESA Pages 不解析 Cloudflare 的 `_headers`/`_redirects`；在 ESA 站点上配置了 5 条「HTTP 响应头修改」规则补齐原 `_headers` 等价：全局 `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`；`/`、`/download` 增加 `X-Rolithax-Render: prerender` 与 `Cache-Control: public, max-age=0, must-revalidate`；`/bundle/*` 为 `public, max-age=31536000, immutable`；`/assets/*` 为 `public, max-age=0, must-revalidate`。规则明细见部署文档。
- **DNS（Cloudflare 仅托管 DNS）**：`wludy.xyz` zone 的 `rolithax` 记录已改为 **CNAME → `rolithax.wludy.xyz.a2.initpp.com`，DNS only（灰云）**（原 `mslx-android-website.pages.dev`，已代理）。ESA 站点 `rolithax.wludy.xyz`（SiteId 196141963556980，CNAME 接入，global）绑定 Pages 自定义域名后自动生成 Edge Routine 记录 `RecordId 196511984902256`。
- **HTTPS**：ESA 免费证书（Let's Encrypt，`ApplyCertificate` HTTP-01）状态 **OK**，有效期 2026-12-26 → 2027-03-26；验证文件放在 `public/.well-known/acme-challenge/`，随 Pages 构建发布。
- **详细步骤、验证与回滚/清理**：见 [`deploy/esa-pages.md`](deploy/esa-pages.md)。

### 旧 Cloudflare Pages（仅回滚保留）

Pages 项目 `mslx-android-website`、`wrangler.jsonc`、Cloudflare 风格的 `functions/`、`public/_redirects`/`_headers`/`_routes.json` 保留用于回滚与本地 `dev:worker`；Cloudflare 的 GitHub 集成在迁移验证后可断开。

上线后验证：

```sh
curl -sI https://rolithax.wludy.xyz/
curl -A Googlebot https://rolithax.wludy.xyz/
curl -A bingbot https://rolithax.wludy.xyz/download
```

检查 HTTP 200、`X-Rolithax-Render: prerender`、正文标题和实际下载链接。浏览器关闭 JavaScript 后仍应显示内容；开启 JavaScript 后检查主题切换、菜单和下载信息更新。
