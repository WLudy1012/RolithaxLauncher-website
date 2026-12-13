# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web

## Stack

Vue 3 single-file components, Vite client and server builds, and build-time prerendering on Cloudflare Pages. Documents are rendered to static HTML at build time and hydrated by the same component tree in the browser; there is no runtime renderer. A single Pages Function serves the public CNB release feed at `/api/releases/cnb`; every other route is static.

## Users

Android Minecraft players who run Java servers on their phones, and operators who manage MSLX Daemon instances from Android or desktop clients.

## Product Purpose

Explain local hosting and remote management, help visitors find the stable release for Android, Windows, or Linux, and link to HarmonyOS NEXT build notes.

## Positioning

Rolithax Launcher is an independent client for managing MSLX Daemon instances and running Minecraft Java servers locally on Android.

## Operating Context

Visitors can use either a phone or desktop browser. Legacy entry URLs redirect to canonical documents. Googlebot, Bingbot, browsers without JavaScript, and ordinary visitors receive the same content. The download page reads public release metadata and keeps the version, attachment, and checksum together for each provider.

## Capabilities and Constraints

- Android supports remote management and local Minecraft Java hosting.
- Windows and Linux stable packages are for remote management.
- The download page offers stable and beta channels; the download source (GitHub or CNB) is selected automatically from measured latency, and beta builds keep their own verified checksums.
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
