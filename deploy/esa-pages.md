# 阿里云 ESA Functions & Pages 部署（2026-12-26 起）

[Rolithax Launcher 官网](https://rolithax.wludy.xyz) 从 Cloudflare Pages 迁移到 **阿里云 ESA「函数和 Pages」**。Cloudflare 只保留 `wludy.xyz` 的 DNS。

## 架构

```
用户 ──HTTPS──► 阿里云 ESA 边缘节点（站点 rolithax.wludy.xyz，CNAME 接入，SiteId 196141963556980）
                  └─ 自定义域名 rolithax.wludy.xyz 已绑定到 Pages 项目 rolithaxlauncher-website
                       ├─ 静态资源：dist/（index.html、download.html、bundle/、assets/…）
                       └─ 边缘函数 entry：server/esa-entry.bundle.js（源码 server/esa-entry.mjs）
                            ├─ /api/releases/cnb、/api/releases/github → 复用 server/release-feed.js
                            ├─ 旧地址 308 重定向（保留 query）
                            ├─ /google308c54d9be376f92(.html) → 200 校验文件
                            ├─ 其它 → env.Assets.fetch()（静态资源 + 响应头 + 404.html）
                            └─ 180 秒内存缓存（?refresh=1 跳过；?probe=1&tag=… 诊断）
```

- **Pages 项目**：`rolithaxlauncher-website`（2026-12-24 创建，GitHub 集成 `WLudy1012/RolithaxLauncher-website`，`main`，`npm install` / `npm run build`，Node 26.x）。本次通过 `CreateRoutineRelatedRecord`（等价 `esa-cli domain add rolithax.wludy.xyz`）把域名绑定到项目；ESA 自动生成 Edge Routine 记录：`RecordCname = rolithax.wludy.xyz.a2.initpp.com`（RecordId `196511984902256`）。
- **esa.jsonc**（仓库根，v3 配置源，会覆盖控制台设置）：
  ```jsonc
  {
    "name": "rolithaxlauncher-website",
    "entry": "./server/esa-entry.bundle.js",
    "installCommand": "npm install",
    "buildCommand": "npm run build",
    "assets": { "directory": "./dist", "htmlHandling": "autoTrailingSlash" },
    "edgeFunctionFirst": true
  }
  ```
  不设置 `assets.notFoundStrategy`：无 `edgeFunctionFirst` 命中时静态资源未命中会交给函数，由函数自己返回 `404.html` + 404 + `no-store`。
- **边缘函数**：`server/esa-entry.mjs`；`scripts/build-esa.mjs` 用 esbuild 将它与 `release-feed.js`、`src/lib/releases.js` 打包为自包含的 `server/esa-entry.bundle.js`（约 18 KB，`npm run build` 会重新生成；已提交保证构建前存在）。`serveRelease` 复用原 `server/release-feed.js` 不改；wrapper 增加 GET/HEAD 缓存（`Map`，180 秒；非 GET/HEAD 直接走 `serveRelease` 返回 405，不读缓存）。
- **重定向/响应头**（原 `public/_redirects`/`_headers` 不再由 Cloudflare Pages 处理，由边缘函数复刻）：
  - `/index.html`、`/mobile`、`/mobile.html` → 308 `/`；`/download.html`、`/download/` → 308 `/download`（preserve query）。
  - `/`、`/download`：200 + `X-Rolithax-Render: prerender` + `Cache-Control: public, max-age=0, must-revalidate`。
  - `/bundle/*`：`Cache-Control: public, max-age=31536000, immutable`；其它静态：`public, max-age=0, must-revalidate`。
  - 所有响应：`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`；404：`Cache-Control: no-store` + `dist/404.html`。
  - `/google308c54d9be376f92` 与 `.html` 两个地址返回 200 验证内容。
- **DNS（Cloudflare 仅解析）**：`wludy.xyz` zone 的 `rolithax` 记录必须是 **CNAME `rolithax.wludy.xyz.a2.initpp.com`，Proxy = DNS only（灰云）**（原为 `mslx-android-website.pages.dev`，已代理）。ESA 站点为 CNAME 接入，需在 DNS 服务商添加该 CNAME；规则目标与旧 ECS 方案相同，但这次指向的是 Pages 的 Edge Routine 记录。
- **HTTPS**：ESA 免费证书（`ApplyCertificate`，type `lets_encrypt`，Id `baba5df14e634292a97de592a0cc0da8`）；当前为 `Applying / pending validation`，HTTP-01 验证文件为 `public/.well-known/acme-challenge/BmSDPViGcENIAu91gi9g22fycnS62YpGtP0sXTyEAqs`，内容 `BmSDPViGcENIAu91gi9g22fycnS62YpGtP0sXTyEAqs.JeThyi7QJnc661A0itW_ekOog8PmP6rapn0Th9BJxOQ`。DNS 切到 ESA 且 Pages 发布后，验证请求由 Pages 静态资源返回；通过后证书生效。若重新申请会得到新 token，需同步更新该文件。
- **ECS 源站已撤除**：迁移中一度尝试 ECS 源站（`/opt/rolithax-site`、nginx `rolithax.wludy.xyz.conf`、systemd `rolithax-origin-api`、ESA A 记录 `196506810194048`、回源规则 http/80）。确认采用 ESA Pages 后已删除 A 记录、把 origin rule 还原为 `follow/80/443/verify on`、删除 ECS 的 vhost/服务/目录；仓库也移除了 `server/origin-api.mjs` 与 `deploy/aliyun/`。

## 首次绑定步骤（已执行）

```bash
# 用仓库根目录的 esa.jsonc（name = rolithaxlauncher-website）作为项目上下文，或直接调用 OpenAPI：
# CreateRoutineRelatedRecord(name='rolithaxlauncher-website', record_name='rolithax.wludy.xyz', site_id=196141963556980)
esa-cli domain add rolithax.wludy.xyz
esa-cli domain list
```

> 另：`CreateRoutineRelatedRecord` 返回 `Status: OK`，`ListRoutineRelatedRecords` 显示 `RecordId 196511984902256`；`ListEdgeRoutineRecords` 显示 `RecordCname: rolithax.wludy.xyz.a2.initpp.com`。

## 发布流程

- 推送 `main` → ESA Pages GitHub 集成自动 `npm install` + `npm run build`（生成 `dist` 与 `server/esa-entry.bundle.js`）→ 部署生产版本。构建日志在 ESA 控制台 Functions & Pages → 项目 → 构建/部署记录。
- 本地验证：
  ```sh
  npm ci
  npm test
  npm run build        # dist + server/esa-entry.bundle.js
  # 可选：用模拟 env.Assets.fetch 的本地测试（.workbuddy/migration/test-esa-entry.mjs）
  ```
- `esa-cli`（本次使用 `F:\rolithax\.workbuddy\esa-cli\node_modules\.bin\esa-cli.cmd`，版本 1.0.14；`ESA_ACCESS_KEY_ID` / `ESA_ACCESS_KEY_SECRET` 环境变量或 `esa-cli login`）：
  - `esa-cli project list` / `esa-cli get` 等查看项目；
  - `esa-cli deployments list` 查看部署；`esa-cli commit` / `deploy` 可用于手动发布（GitHub 集成是主路径）。
  - 注意：`domain add/list` 需要当前目录有 `esa.jsonc`（name 指向项目）。

## 上线验收清单

- DNS：`Resolve-DnsName rolithax.wludy.xyz` 返回 ESA 边缘 IP（不再是 Cloudflare 的 104.21.x / 172.67.x）；`CNAME` 为 `rolithax.wludy.xyz.a2.initpp.com`。
- 证书：`ListCertificates(site_id=196141963556980)` 状态 `OK` 且 Fingerprint/NotAfter 有值。
- 公网（HTTPS）：
  - `/`、`/download` → 200，含 `X-Rolithax-Render: prerender`、`Cache-Control: public, max-age=0, must-revalidate`，正文标题/三卡片/下载页标题正确；
  - `/download/`、`/download.html` → 308 `/download`；`/index.html`、`/mobile`、`/mobile.html` → 308 `/`；带 `?x=1` 保留 query；
  - `/google308c54d9be376f92(.html)` → 200；`/nonexistent-xyz` → 404 + `Cache-Control: no-store` + 站点 404 页；
  - `/bundle/*` → `immutable`；`/assets/*` → 200 + `public, max-age=0, must-revalidate`；
  - `/api/releases/cnb`、`/api/releases/github`、`?channel=beta` → 200 JSON `public, max-age=180`；`?probe=1&tag=bad` → 400 JSON `no-store`；POST → 405 + `Allow: GET, HEAD`；`?refresh=1` 可用；
  - 浏览器访问 `/`：首屏、主题切换、菜单、下载页版本/测速正常；`/download` 下载链接可用。
- 记录：`journal`/ESA 控制台函数日志；`curl -sI` 结果保存到工作目录 `.workbuddy/migration/`。

## 回滚

Cloudflare Pages 项目 `mslx-android-website` 与 `wrangler.jsonc`/`functions/`/`public/_redirects`/`public/_headers` 暂留。回滚：Cloudflare DNS 把 `rolithax` 改回原 `mslx-android-website.pages.dev`（Proxied 橙云）；如需同时保留 ESA 绑定可 `esa-cli domain delete rolithax.wludy.xyz` 或 `DeleteRoutineRelatedRecord`。

## 旧 ECS 源站清理（如仍需手动确认）

```bash
# ECS 上（已执行，留档）
systemctl disable --now rolithax-origin-api
rm -f /etc/systemd/system/rolithax-origin-api.service /www/server/panel/vhost/nginx/rolithax.wludy.xyz.conf
rm -rf /opt/rolithax-site
systemctl daemon-reload && nginx -t && nginx -s reload
```
