# 阿里云 ESA Functions & Pages 部署（2026-12-26 起）

[Rolithax Launcher 官网](https://rolithax.wludy.xyz) 从 Cloudflare Pages 迁移到 **阿里云 ESA「函数和 Pages」**。Cloudflare 只保留 `wludy.xyz` 的 DNS；`hzqj2701.top` 等其他站点不受影响。

## 当前架构

```
用户 ──HTTPS──► 阿里云 ESA 边缘节点（站点 rolithax.wludy.xyz，CNAME 接入，SiteId 196141963556980，global）
                  └─ 自定义域名 rolithax.wludy.xyz 已绑定到 Pages 项目 rolithaxlauncher-website
                       ├─ 静态资源（Pages 直接分发，htmlHandling=autoTrailingSlash）：
                       │    /（index.html）、/download（download.html）、/bundle/*、/assets/*、
                       │    /theme.js、/robots.txt、/sitemap.xml、/404.html（未命中默认 404）
                       └─ 边缘函数（仅 edgeFunctionFirst 命中的路径；entry=server/esa-entry.bundle.js）：
                            ├─ /api/releases/cnb、/api/releases/github（?channel=beta、?refresh=1、?probe=1&tag=…）
                            ├─ /index.html、/mobile、/mobile.html → 308 /
                            ├─ /download.html、/download/ → 308 /download（保留 query）
                            ├─ /google308c54d9be376f92(.html) → 200（内嵌验证内容）
                            └─ 其余命中函数的静态未命中 → 内嵌 dist/404.html + 404 + no-store
                     响应头：ESA 站点的 HTTP 响应头修改规则补齐（见下表）
```

- **Pages 项目**：`rolithaxlauncher-website`（GitHub 集成 `WLudy1012/RolithaxLauncher-website`，`main`，`npm install` / `npm run build`，Node 26.x）。通过 `CreateRoutineRelatedRecord(name='rolithaxlauncher-website', record_name='rolithax.wludy.xyz', site_id=196141963556980)` 完成绑定（等价 `esa-cli domain add rolithax.wludy.xyz`），返回 `RecordId 196511984902256`。
- **GitHub 推送自动部署**：`main` 每次 push 触发 Pages 构建；本次迁移的提交：
  - `208de23`（首版：esa.jsonc + 边缘函数）→ build `196512301404288` succeed
  - `ec1c09a`（临时 `/__env` 诊断）→ build `196512721913976` succeed
  - `a26f337`（修复：不依赖 `env.Assets`）→ build `196512926269564` succeed
- **esa.jsonc**（仓库根，配置唯一来源，覆盖控制台）：
  ```jsonc
  {
    "name": "rolithaxlauncher-website",
    "entry": "./server/esa-entry.bundle.js",
    "installCommand": "npm install",
    "buildCommand": "npm run build",
    "assets": { "directory": "./dist", "htmlHandling": "autoTrailingSlash" },
    "edgeFunctionFirst": [
      "/api/releases/*", "/index.html", "/mobile", "/mobile.html",
      "/download.html", "/download/", "/google308c54d9be376f92", "/google308c54d9be376f92.html"
    ]
  }
  ```
- **构建**：`npm run build` = `node scripts/build.mjs && node scripts/build-esa.mjs`。
  - `scripts/build.mjs`：Vite 客户端 + SSR 预渲染 → `dist/`（HTML、bundle、assets、404.html…）。
  - `scripts/build-esa.mjs`：读取 `dist/404.html` 生成 `server/esa-404.generated.js`；用 esbuild（devDependency `esbuild@0.28.2`）把 `server/esa-entry.mjs` + `release-feed.js` + `src/lib/releases.js` + 404 模块打成自包含 ESM `server/esa-entry.bundle.js`（约 18 KB）。两者随仓库提交，保证 `entry` 在构建前存在；构建时会重新生成。
- **重要运行时事实（实测）**：ESA Pages 边缘函数的 `env` 只有 `waitUntil`，**没有 `env.Assets`**（`/__env` 临时诊断返回 `envKeys:["waitUntil"]`, `assetsType:"undefined"`）。首版按文档尝试 `edgeFunctionFirst: true` + `env.Assets.fetch()`，线上返回 `599 JsExecutionError: Cannot read properties of undefined (reading 'fetch')`；改为「仅动态/重定向路径优先执行函数，静态资源由 Pages 直接分发，函数不读静态资源」后正常。`edgeFunctionFirst` 用路径数组实现。
- **`server/esa-entry.mjs`**：复用 `server/release-feed.js`（不改逻辑）；wrapper 的 180 秒内存缓存只用于 GET/HEAD 且非 probe/refresh（非 GET/HEAD 直接交给 `serveRelease` 返回 405，避免 POST 命中 GET 缓存）；`waitUntil` 传入 no-op。Google 验证内容内嵌（`google-site-verification: google308c54d9be376f92.html`）。
- **响应头规则**（ESA 站点 → HTTP 响应头修改；ESA Pages 不解析 Cloudflare 的 `_headers`/`_redirects`）：

  | ConfigId | 规则名 / 匹配 | 操作 |
  | --- | --- | --- |
  | 537701705127936 | 全局（无 rule） | add `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin` |
  | 537701705127937 | `rolithax-html-home`：`(http.request.uri.path eq "/")`，sequence 1 | add `X-Rolithax-Render: prerender`、`Cache-Control: public, max-age=0, must-revalidate` |
  | 537701705127938 | `rolithax-html-download`：`(http.request.uri.path eq "/download")`，sequence 2 | 同上 |
  | 537701705125888 | `rolithax-bundle-immutable`：`starts_with(http.request.uri.path, "/bundle/")`，sequence 3 | add `Cache-Control: public, max-age=31536000, immutable` |
  | 537701705125889 | `rolithax-assets-revalidate`：`starts_with(http.request.uri.path, "/assets/")`，sequence 4 | add `Cache-Control: public, max-age=0, must-revalidate` |

  - 函数自身响应已带安全头/Cache-Control（API `180` 秒、probe `no-store`、404 `no-store`）；全局规则对这些响应去重后仍为单值。`/theme.js`、`/robots.txt`、`/sitemap.xml` 没有额外自定义 Cache-Control（可接受；需要时可加规则）。
- **DNS（Cloudflare 仅解析）**：`wludy.xyz` zone 的 `rolithax` 记录已从 `mslx-android-website.pages.dev`（已代理）改为 **CNAME `rolithax.wludy.xyz.a2.initpp.com`，Proxy = DNS only（灰云）**。切换后 `1.1.1.1` / `8.8.8.8` 返回 ESA 边缘 IP；本机 Windows 解析器一度仍有旧 Cloudflare IP 缓存（访问显示 Cloudflare 522），用 DoH/`--resolve` 验证以权威解析为准。
- **HTTPS**：ESA 免费证书（`ApplyCertificate`，Let's Encrypt，HTTP-01，Id `baba5df14e634292a97de592a0cc0da8`）状态 **OK**：NotBefore 2026-12-26 15:13:11 UTC，NotAfter 2027-03-26 15:13:10 UTC，SAN `rolithax.wludy.xyz`，FingerprintSha256 前缀 `296520509da036eb`。验证文件在 `public/.well-known/acme-challenge/BmSDPViGcENIAu91gi9g22fycnS62YpGtP0sXTyEAqs`，随 Pages 发布。若重新申请证书会换 token，需更新该文件。
- **不再使用 ECS 源站**：迁移中途曾按「ECS + ESA 回源」搭建过 `/opt/rolithax-site`、nginx vhost、systemd `rolithax-origin-api`，并创建过 ESA A 记录 `196506810194048`；确认采用 ESA Pages 后已全部撤除：删除 A 记录、origin rule 还原为 `follow/80/443/verify on`、删除 ECS 上服务/vhost/目录。仓库不包含 ECS 部署文件。

## 复现 / 发布

- 推送 `main` 即触发 ESA Pages GitHub 集成构建（`npm install` → `npm run build` → 发布 `dist` 与 `server/esa-entry.bundle.js`）。
- 本地：`npm ci` → `npm test`（29 项）→ `npm run build`。
- 查看构建/版本（使用 `F:\rolithax\.workbuddy\esa-sdk-test` 的 `alibabacloud_esa20240910`，AK/SK 只用环境变量，不落盘）：
  - `ListRoutineBuilds(routine_name='rolithaxlauncher-website')`
  - `ListRoutineCodeVersions(name='rolithaxlauncher-website')`
  - `ListRoutineRelatedRecords(name='rolithaxlauncher-website')`
  - `ListHttpResponseHeaderModificationRules(site_id=196141963556980)`
  - `ListCertificates(site_id=196141963556980)`
- ESA CLI（`F:\rolithax\.workbuddy\esa-cli\node_modules\.bin\esa-cli.cmd`，v1.0.14）：`ESA_ACCESS_KEY_ID`/`ESA_ACCESS_KEY_SECRET` 环境变量即可；`project list`、`domain list`（需在含 `esa.jsonc` 的目录运行）。

## 上线验收（2026-12-27 实际执行）

- **DNS**：`nslookup -type=CNAME rolithax.wludy.xyz 1.1.1.1` → `rolithax.wludy.xyz.a2.initpp.com`；`8.8.8.8` A 记录返回 ESA 边缘 IP（101.227.22.111 / 61.170.79.210 / 117.68.90.75 / 61.175.227.148 / 117.21.229.22 / 180.97.232.150 等）。Cloudflare 表格显示 `rolithax` 内容 `rolithax.wludy.xyz.a2.initpp.com`、状态「仅 DNS」。
- **证书**：`ListCertificates` → `Status: OK`、Issuer `Let's Encrypt`。
- **ESA 边缘实测**（`curl --resolve rolithax.wludy.xyz:443:163.181.166.179`）：
  - `/`、`/download` → 200，`X-Rolithax-Render: prerender`、`Cache-Control: public, max-age=0, must-revalidate`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`；标题「Rolithax Launcher · 手机开服与远端管理」/「下载 · Rolithax Launcher」。
  - `/download/`、`/download.html` → 308 `Location: /download`；`/index.html`、`/mobile`、`/mobile.html` → 308 `Location: /`；带 `?x=1` 保留 query。
  - `/google308c54d9be376f92` 与 `.html` → 200，`Cache-Control: public, max-age=0, must-revalidate`。
  - `/bundle/main-BCWf7nJa.js`、`/bundle/main-B7NWGhNx.css` → 200 + `Cache-Control: public, max-age=31536000, immutable`（线上构建在 Node 26 下的 hash 与本地 Node 24 不同，以线上 index.html 引用为准）。
  - `/assets/rolithax-logo.png` → 200 + `public, max-age=0, must-revalidate`。
  - `/nonexistent-xyz` → 404 站点 404 页面（由 Pages 404 处理；内容含 404 标题）。
  - `/api/releases/cnb`、`/api/releases/github`、`?channel=beta` → 200 `application/json` + `public, max-age=180`；`?probe=1&tag=bad` → 400 JSON + `no-store`；`POST /api/releases/cnb` → 405 + `Allow: GET, HEAD`；`HEAD` 200 无 body；未知 `/api/releases/xxx` → 404 站点 404 页 + `no-store`。
- **浏览器实测**（Playwright Chromium，`--host-resolver-rules=MAP rolithax.wludy.xyz 163.181.166.179`）：
  - 首页：标题、h1「随时管理你的 Minecraft 服务器」、预渲染正文、主题切换正常；截图 `.workbuddy/migration/live/home-1440.png`。
  - `/download`：标题「下载 · Rolithax Launcher」、稳定版 v1.9.3、APK/EXE/Linux 下载项；`/download/` 重定向落到 `/download`；`/api/releases/cnb` 请求 200；截图 `.workbuddy/migration/live/download-1440.png`。
  - `/nonexistent-xyz` → 404 页面。
  - 浏览器控制台的 3 条 403 来自页面按设计直接预取 `api.github.com`（GitHub 对共享出口的未认证限流）；同源 `/api/releases/github` 仍 200（边缘函数 fallback 正常），页面显示 CNB 数据；不是本次迁移问题。基线同样依赖该降级。
- **本地验证**：`npm test` 29/29；`npm run build` 成功；边缘函数本地测试（`.workbuddy/migration/test-esa-entry2.mjs`，17 项）覆盖重定向/query、Google 验证、API 缓存、beta、probe 400、POST 405、HEAD、未知 API 404 全过。
- **旧 Cloudflare DNS/Pages** 未删除，作为回滚保留；`/api/releases/*` 等动态路径已由 ESA 边缘函数接管。

## 回滚

1. Cloudflare → wludy.xyz → DNS：把 `rolithax` 记录改回 `mslx-android-website.pages.dev`，Proxy 开（橙云）。
2. ESA 可选：`DeleteRoutineRelatedRecord(name='rolithaxlauncher-website', record_id=196511984902256, record_name='rolithax.wludy.xyz', site_id=196141963556980)` 或 `esa-cli domain delete rolithax.wludy.xyz`；删除本次新增的 5 条响应头规则（ConfigIds 见上表）可恢复默认头。
3. Cloudflare Pages 项目 `mslx-android-website`、`wrangler.jsonc`、`functions/`、`public/_redirects`、`public/_headers`、`public/_routes.json` 保留。
