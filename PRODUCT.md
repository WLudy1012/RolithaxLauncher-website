# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web

## Stack

Vue 3 single-file components, Vite client and server builds, and build-time prerendering. Documents are rendered to static HTML at build time and hydrated by the same component tree in the browser; there is no runtime renderer. The site is hosted on Aliyun ESA Functions & Pages (`rolithaxlauncher-website`): static assets are served directly from `dist`, while a single edge entry (`server/esa-entry.mjs`, bundled to `server/esa-entry.bundle.js`) handles the public `/api/releases/cnb` and `/api/releases/github` metadata routes, legacy redirects and the Google verification file for the paths listed in `esa.jsonc` `edgeFunctionFirst`; static-asset response headers are applied by ESA HTTP response-header rules. Cloudflare keeps only DNS. Their optional `?probe=1&tag=...` endpoint reports edge diagnostics only. GitHub requests use the second route only when the direct API request fails.

## Users

Android Minecraft players who run Java servers on their phones, and operators who manage remote instances from Android or desktop clients.

## Product Purpose

Explain local hosting and remote management, illustrate Schema using a local Chunky task, help visitors find stable or Beta releases, and link to HarmonyOS NEXT build notes. The QQ group is available in the header and in the static footer.

## Positioning

Rolithax Launcher is an independent client for managing MSLX Daemon instances and running Minecraft Java servers locally on Android.

## Operating Context

Visitors can use either a phone or desktop browser. Legacy entry URLs redirect to canonical documents. Googlebot, Bingbot, browsers without JavaScript, and ordinary visitors receive the same content. The download page reads public release metadata and keeps the version, attachment, and checksum together for each provider.

## Capabilities and Constraints

- Android supports remote management and local Minecraft Java hosting.
- Windows and Linux stable packages are for remote management.
- Android and Windows can connect to MSLX, MCSL Future, MCSManager 10 and Pterodactyl. Linux uses MSLX.
- The homepage and download page offer Beta only when it is ahead of stable across both mirrors. Old Beta links fall back to stable and preserve platform anchors. Newer releases take priority. For equal versions, the browser times direct checksum downloads and visitors can override the automatic choice. Downloads retain their own source, version and checksum.
- HarmonyOS NEXT HAP and device verification are pending.
- Development screenshots are labeled as such.
- The site works without WebGL and follows reduced-motion preferences.
- Download attachments depend on the public release and the selected provider.

## Brand Commitments

Use the Rolithax Launcher name and supplied logo. Keep the AGPL-3.0 license and disclaimer links available in the footer.

## Evidence on Hand

- Android source and usage guide in the [RolithaxLauncher repository](https://github.com/WLudy1012/RolithaxLauncher).
- Project imagery and labeled development screenshots in `public/assets/`.
- Download sources and version snapshots in `src/lib/`.
