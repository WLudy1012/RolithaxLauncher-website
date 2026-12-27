// src/lib/releases.js
var TAG = /^v\d+(?:\.\d+){1,3}(?:-(?:Beta|Force))?$/;
var RUNTIME = /^jre(\d+)-[\w.-]+\.tar\.(?:xz|gz)$/i;
var SHA256 = /^[a-f0-9]{64}$/i;
var APK = {
  current: "RolithaxLauncher.apk",
  full: "app-release.apk",
  lite: "app-release-lite.apk"
};
var DESKTOP = {
  windows: "RolithaxLauncher-Windows-x64-Setup.exe",
  linux: "RolithaxLauncher-Linux.tar.gz"
};
var PROVIDERS = {
  cnb: {
    name: "CNB",
    releases: "https://cnb.cool/WLudy/RolithaxLauncher/-/releases",
    latest: "https://cnb.cool/WLudy/RolithaxLauncher/-/releases/latest"
  },
  github: {
    name: "GitHub",
    releases: "https://github.com/WLudy1012/RolithaxLauncher/releases",
    latest: "https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases/latest"
  }
};
var runtimes = [
  ["jre8-universal.tar.xz", 9540292, "150072cfa1d9e037c31e4bf9770aa5470ae46d0bfefd366b7ce5b2f940ede3f3"],
  ["jre8-arm64-bin.tar.xz", 4347796, "deed9083a1047af1afaf2d7f1a2de4ae39fadf62c52881f075793e80274956cf"],
  ["jre8-x86_64-bin.tar.xz", 6182832, "37c3f7214ce3086575d7210baa25aee130d8db28c57739f598d24dfbfff32612"],
  ["jre17-arm64-20210825-release.tar.xz", 38065004, "c64583ac2e0ec8857e43456fa9adcf482c6a8e454a7133173bf15692d2478b8d"],
  ["jre17-x86_64-20210825-release.tar.xz", 39230848, "ebbdf75ab864a83671a108032c30e67174f79cc19596cfc1d7bfb71be26b6e71"],
  ["jre21-arm64-20260223-release.tar.xz", 29922352, "d055fc953771e6cfd2206ef770ca675d69b5e4cfd9f3f1e6820ba5820c3cc1dc"],
  ["jre25-arm64-20260223-release.tar.xz", 39109820, "0fdf6d19fe66ea61c12caa24bd655227ddb0d7d9c16c0f13281a7c2878635286"]
];
var knownPackages = /* @__PURE__ */ new Set([...Object.values(APK), ...Object.values(DESKTOP), "SHA256SUMS.txt"]);
function isKnownAsset(name) {
  return knownPackages.has(name) || RUNTIME.test(name);
}
function normalizeHash(value) {
  const hash = typeof value === "string" ? value.trim().replace(/^sha256:/i, "") : "";
  return SHA256.test(hash) ? hash.toLowerCase() : null;
}
function readReleaseNotesHashes(notes) {
  const hashes = /* @__PURE__ */ new Map();
  if (typeof notes !== "string") return hashes;
  for (const line of notes.split(/\r?\n/)) {
    if (!line.trimStart().startsWith("|")) continue;
    const [name, ...columns] = line.split("|").slice(1).map((value) => value.trim().replace(/^`|`$/g, ""));
    if (!isKnownAsset(name)) continue;
    const hash = columns.map(normalizeHash).find(Boolean);
    if (hash) hashes.set(name, hash);
  }
  return hashes;
}
function normalizeRelease(payload, source) {
  const provider = PROVIDERS[source];
  const tag = payload?.tag_name;
  if (!provider || typeof tag !== "string" || !TAG.test(tag) || payload.draft || !Array.isArray(payload.assets)) {
    throw new Error("Invalid public release");
  }
  const hashes = readReleaseNotesHashes(payload.body);
  const assets = /* @__PURE__ */ Object.create(null);
  for (const asset of payload.assets) {
    if (!asset || !isKnownAsset(asset.name)) continue;
    assets[asset.name] = {
      name: asset.name,
      size: Number.isSafeInteger(asset.size) && asset.size > 0 ? asset.size : null,
      hash: normalizeHash(asset.digest) || normalizeHash(asset.hash_value) || hashes.get(asset.name) || null,
      url: provider.releases + "/download/" + encodeURIComponent(tag) + "/" + encodeURIComponent(asset.name)
    };
  }
  if (!Object.values(APK).some((name) => assets[name])) throw new Error("No Android packages in release");
  return {
    tag,
    publishedAt: typeof payload.published_at === "string" ? payload.published_at : null,
    releaseUrl: provider.releases + "/tag/" + encodeURIComponent(tag),
    assets
  };
}
var stableSnapshots = {
  cnb: {
    tag: "v1.9.4",
    publishedAt: "2026-12-27T00:24:37Z",
    assets: [
      ["RolithaxLauncher.apk", 15048525, "8bd0f424d5c31fb8dabc8239089c2224e258a4f866518e812c3247f106ac0219"],
      [DESKTOP.windows, 68539221, "bd7787391314a382a8d88c16c51336d85d0f7429d2b7adaf61e715cc8f976c3b"],
      [DESKTOP.linux, 81774297, "b40fd16699512c39e96dac370d83e6f62edf3271674608aa76c0f90a6056ea2a"],
      ...runtimes,
      ["SHA256SUMS.txt", 761, "3077c3a2743a6caef4a5144c902fcd2d9c5fc601cb90ef9d095aaa1611256fce"]
    ]
  },
  github: {
    tag: "v1.9.4",
    publishedAt: "2026-12-27T00:16:49Z",
    assets: [
      ["RolithaxLauncher.apk", 15048525, "c05b0e62023fed981399113a027abd5d09a313ffb7a907650ad169ab00e3fa45"],
      ["RolithaxLauncher-Windows-x64-Setup.exe", 68539221, "bd7787391314a382a8d88c16c51336d85d0f7429d2b7adaf61e715cc8f976c3b"],
      ["RolithaxLauncher-Linux.tar.gz", 81774297, "b40fd16699512c39e96dac370d83e6f62edf3271674608aa76c0f90a6056ea2a"],
      ...runtimes,
      ["SHA256SUMS.txt", 962, "21911edaa10c56b32cf377a106372b3bb87dd5c891c6f4255e980c764d68e3e3"]
    ]
  }
};
var betaSnapshots = {
  cnb: {
    tag: "v1.9.1-Beta",
    publishedAt: "2026-12-13T01:41:05Z",
    assets: [
      [APK.current, 14730722, "66737888ce79b9200096e25b6682c424f3ea209afdcf48a69ad5480d43bcfd04"],
      ...runtimes,
      ["SHA256SUMS.txt", 761, "372e3ca67e20c063bcd743566ca21114d0e550fdd73c06070df882d8d80c2125"]
    ]
  },
  github: {
    tag: "v1.9.1-Beta",
    publishedAt: "2026-12-13T01:38:20Z",
    assets: [
      [APK.current, 14730722, "37bbc47ad281b2c81561a5938d7ca4e029fd4843992b6f7d83d03c01266e50fc"],
      [DESKTOP.windows, 68448769, "765705965a6926bf594d3b97dd32dc0cf4a7032af678362df80fd0b5d43ee52f"],
      [DESKTOP.linux, 81304416, "56d700687869e168c7040a09e79642edc18c400fde3219808d8dc0ab523e5710"],
      ...runtimes,
      ["SHA256SUMS.txt", 962, "13dcc5f28eb91f8d479fb2ed58030e27272816f74965eed62a20a19ce85ecbca"]
    ]
  }
};
function releaseSnapshots(channel = "stable") {
  const snapshots = channel === "beta" ? betaSnapshots : stableSnapshots;
  return Object.fromEntries(Object.entries(snapshots).map(([source, snapshot]) => [
    source,
    normalizeRelease({
      tag_name: snapshot.tag,
      published_at: snapshot.publishedAt,
      assets: snapshot.assets.map(([name, size, digest]) => ({ name, size, digest }))
    }, source)
  ]));
}
function versionOrder(tag) {
  const [version, channel] = tag.slice(1).split("-");
  const parts = version.split(".").map(Number);
  while (parts.length < 4) parts.push(0);
  return [...parts, channel === "Beta" ? 0 : channel === "Force" ? 2 : 1];
}
function compareVersions(first, second) {
  const secondOrder = versionOrder(second);
  return versionOrder(first).map((number, index) => number - secondOrder[index]).find(Boolean) || 0;
}
function pickBetaRelease(list) {
  if (!Array.isArray(list)) throw new Error("Invalid release list");
  const candidates = list.filter((item) => item && !item.draft && item.prerelease === true && typeof item.tag_name === "string" && TAG.test(item.tag_name) && item.tag_name.endsWith("-Beta"));
  if (!candidates.length) throw new Error("No beta release");
  candidates.sort((first, second) => compareVersions(second.tag_name, first.tag_name));
  return candidates[0];
}

// server/release-feed.js
var providers = {
  cnb: {
    stable: "https://cnb.cool/WLudy/RolithaxLauncher/-/releases/latest",
    beta: "https://cnb.cool/WLudy/RolithaxLauncher/-/releases",
    probe: (tag) => `https://cnb.cool/WLudy/RolithaxLauncher/-/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`
  },
  github: {
    stable: "https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases/latest",
    beta: "https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases?per_page=20",
    probe: (tag) => `https://github.com/WLudy1012/RolithaxLauncher/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`
  }
};
var limit = 1024 * 1024;
var TAG2 = /^v\d+(?:\.\d+){1,3}(?:-(?:Beta|Force))?$/;
async function readText(response) {
  if (!response.ok) throw new Error("Upstream HTTP " + response.status);
  if (!response.body) throw new Error("Invalid upstream content");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let length = 0;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error("Upstream response too large");
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {
    });
    reader.releaseLock();
  }
}
var githubRepo = "https://github.com/WLudy1012/RolithaxLauncher";
async function githubManifest(beta) {
  const request = {
    headers: { "Accept-Encoding": "gzip", "User-Agent": "RolithaxLauncher-website" },
    signal: AbortSignal.timeout(4500)
  };
  const feed = await readText(await fetch(githubRepo + "/releases.atom", request));
  const entries = [];
  for (const [, entry] of feed.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const link = entry.match(/<link\s[^>]*href="([^"]+)"/)?.[1];
    const prefix = githubRepo + "/releases/tag/";
    if (!link?.startsWith(prefix)) continue;
    const tag2 = link.slice(prefix.length);
    if (!TAG2.test(tag2) || tag2.endsWith("-Beta") !== beta) continue;
    const date2 = entry.match(/<updated>([^<]+)<\/updated>/)?.[1];
    if (Number.isFinite(Date.parse(date2))) entries.push({ tag: tag2, date: date2 });
  }
  if (!entries.length) throw new Error("No matching GitHub release");
  const { tag, date } = entries.sort((a, b) => compareVersions(b.tag, a.tag))[0];
  const manifest = await readText(await fetch(providers.github.probe(tag), request));
  const previous = releaseSnapshots(beta ? "beta" : "stable").github;
  const assets = [];
  for (const line of manifest.split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) \*? ?([\w.-]+)$/i.exec(line);
    if (!match) continue;
    const [, digest, name] = match;
    const old = previous.assets[name];
    const size = previous.tag === tag && old?.hash === digest ? old.size : null;
    assets.push({ name, size, digest });
  }
  if (!assets.some((asset) => asset.name === APK.current)) throw new Error("Incomplete GitHub manifest");
  assets.push({ name: "SHA256SUMS.txt", size: new TextEncoder().encode(manifest).length });
  return { tag_name: tag, published_at: date, prerelease: beta, assets };
}
async function upstreamRelease(source, beta) {
  try {
    const response = await fetch(providers[source][beta ? "beta" : "stable"], {
      headers: { Accept: "application/json", "Accept-Encoding": "gzip", "User-Agent": "RolithaxLauncher-website" },
      redirect: "manual",
      signal: AbortSignal.timeout(source === "github" ? beta ? 4e3 : 2e3 : beta ? 9e3 : 7e3)
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Invalid release API response " + response.status);
    }
    const payload = JSON.parse(await readText(response));
    return beta ? pickBetaRelease(payload) : payload;
  } catch (error) {
    if (source !== "github") throw error;
    return githubManifest(beta);
  }
}
async function getRelease({ request, waitUntil }, source) {
  const requestUrl = new URL(request.url);
  const beta = requestUrl.searchParams.get("channel") === "beta";
  const refresh = requestUrl.searchParams.get("refresh") === "1";
  const cache = globalThis.caches?.default;
  const cacheUrl = new URL("/api/releases/" + source, request.url);
  if (beta) cacheUrl.searchParams.set("channel", "beta");
  const key = new Request(cacheUrl);
  const cached = refresh ? void 0 : await cache?.match(key).catch(() => void 0);
  if (cached) return cached;
  try {
    const release = await upstreamRelease(source, beta);
    if (!TAG2.test(release?.tag_name) || !Array.isArray(release.assets) || release.draft || !!release.prerelease !== beta || release.tag_name.endsWith("-Beta") !== beta) {
      throw new Error("Invalid release");
    }
    const response = Response.json({
      tag_name: release.tag_name,
      name: release.name,
      body: source === "github" ? release.body : void 0,
      published_at: release.published_at,
      draft: release.draft,
      prerelease: release.prerelease,
      assets: release.assets.map((asset) => ({
        name: asset?.name,
        size: asset?.size,
        hash_value: asset?.hash_value,
        digest: asset?.digest,
        brower_download_url: asset?.brower_download_url ?? asset?.browser_download_url
      }))
    }, { headers: { "Cache-Control": refresh ? "no-store" : "public, max-age=180" } });
    if (cache && !refresh) waitUntil(cache.put(key, response.clone()).catch(() => {
    }));
    return response;
  } catch (error) {
    console.warn(source, "release metadata", error instanceof Error ? error.message : "request failed");
    return Response.json({ error: "Release metadata unavailable" }, {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
async function probeRelease(source, tag) {
  if (!TAG2.test(tag)) {
    return Response.json({ ok: false, error: "Invalid tag" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const started = performance.now();
  try {
    const upstream = await fetch(providers[source].probe(tag), {
      headers: { "User-Agent": "RolithaxLauncher-website", Accept: "text/plain" },
      redirect: "follow",
      signal: AbortSignal.timeout(4e3)
    });
    const latencyMs = Math.max(0, Math.round(performance.now() - started));
    const status = upstream.status;
    await upstream.body?.cancel().catch(() => {
    });
    if (!upstream.ok) {
      return Response.json({ ok: false, source, tag, status, latencyMs }, {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      });
    }
    return Response.json({ ok: true, source, tag, status, latencyMs }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    console.warn(source, "release probe", error instanceof Error ? error.message : "request failed");
    return Response.json({ ok: false, source, tag, error: "Probe failed" }, {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
async function serveRelease(context, source) {
  const { method } = context.request;
  if (!["GET", "HEAD"].includes(method)) {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" }
    });
  }
  const url = new URL(context.request.url);
  if (url.searchParams.get("probe") === "1") {
    const response2 = await probeRelease(source, url.searchParams.get("tag") ?? "");
    return method === "HEAD" ? new Response(null, response2) : response2;
  }
  const response = await getRelease(context, source);
  return method === "HEAD" ? new Response(null, response) : response;
}

// server/esa-404.generated.js
var esa_404_generated_default = '<!doctype html>\r\n<html lang="zh-CN">\r\n  <head>\r\n    <meta charset="utf-8">\r\n    <meta name="viewport" content="width=device-width, initial-scale=1">\r\n    <meta name="robots" content="noindex">\r\n    <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">\r\n    <title>\u9875\u9762\u4E0D\u5B58\u5728 \xB7 Rolithax Launcher</title>\r\n    <script src="/theme.js"></script>\r\n    <style>\r\n      body { display:grid; margin:0; place-items:center; min-height:100dvh; background:#eff7ff; color:#101f38; font-family:system-ui,sans-serif; text-align:center }\r\n      main { padding:32px 20px }\r\n      img { width:min(72vw,320px); height:auto }\r\n      h1 { font-size:clamp(1.6rem,4vw,2.3rem); margin-bottom:12px }\r\n      p { margin:0 0 28px; line-height:1.8 }\r\n      a { display:inline-block; padding:12px 16px; color:#165ddc; font-weight:600; text-decoration:none }\r\n      a:hover { text-decoration:underline }\r\n      a:last-child { color:#fff; background:#165ddc; border-radius:12px }\r\n      [data-theme=dark] body { color:#f0f6ff; background:#0d1522 }\r\n      [data-theme=dark] a:first-of-type { color:#8cbfff }\r\n    </style>\r\n  </head>\r\n  <body>\r\n    <main>\r\n      <img src="/assets/island-small.webp" width="720" height="611" alt="">\r\n      <h1>404 \xB7 \u9875\u9762\u4E0D\u5B58\u5728</h1>\r\n      <p>\u8BF7\u68C0\u67E5\u94FE\u63A5\uFF0C\u6216\u4ECE\u9996\u9875\u91CD\u65B0\u8FDB\u5165\u3002</p>\r\n      <a href="/">\u8FD4\u56DE\u9996\u9875</a> <a href="/download">\u4E0B\u8F7D Rolithax</a>\r\n    </main>\r\n  </body>\r\n</html>\r\n';

// server/esa-entry.mjs
var API = { "/api/releases/cnb": "cnb", "/api/releases/github": "github" };
var REDIRECTS = /* @__PURE__ */ new Map([
  ["/index.html", "/"],
  ["/mobile", "/"],
  ["/mobile.html", "/"],
  ["/download.html", "/download"],
  ["/download/", "/download"]
]);
var GOOGLE_VERIFY = "/google308c54d9be376f92";
var GOOGLE_VERIFY_FILE = "/google308c54d9be376f92.html";
var GOOGLE_VERIFY_HTML = "google-site-verification: google308c54d9be376f92.html";
var SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};
var API_TTL_MS = 18e4;
var apiCache = /* @__PURE__ */ new Map();
async function handleApi(request, source) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return serveRelease({ request, waitUntil: (promise) => Promise.resolve(promise).catch(() => {
    }) }, source);
  }
  const probe = url.searchParams.get("probe") === "1";
  const refresh = url.searchParams.get("refresh") === "1";
  const key = source + (url.searchParams.get("channel") === "beta" ? ":beta" : ":stable");
  if (!probe && !refresh) {
    const hit = apiCache.get(key);
    const now = Date.now();
    if (hit && hit.expires > now) {
      const headers = new Headers(hit.headers);
      headers.set("Age", String(Math.max(0, Math.floor((now + API_TTL_MS - hit.expires) / 1e3))));
      return new Response(request.method === "HEAD" ? null : hit.body, { status: hit.status, headers });
    }
  }
  const response = await serveRelease({ request, waitUntil: (promise) => Promise.resolve(promise).catch(() => {
  }) }, source);
  if (request.method === "GET" && response.status === 200 && !probe && !refresh) {
    const body = await response.clone().text();
    if (body) apiCache.set(key, { body, status: 200, headers: [...response.headers], expires: Date.now() + API_TTL_MS });
    if (apiCache.size > 16) apiCache.delete(apiCache.keys().next().value);
  }
  return response;
}
function notFound(request) {
  return new Response(request.method === "HEAD" ? null : esa_404_generated_default, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS
    }
  });
}
var esa_entry_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const source = API[path];
    if (source) return handleApi(request, source);
    const redirectTarget = REDIRECTS.get(path);
    if (redirectTarget) {
      return new Response(null, { status: 308, headers: { Location: redirectTarget + url.search } });
    }
    if (path === GOOGLE_VERIFY || path === GOOGLE_VERIFY_FILE) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      return new Response(request.method === "HEAD" ? null : GOOGLE_VERIFY_HTML, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=0, must-revalidate",
          ...SECURITY_HEADERS
        }
      });
    }
    return notFound(request);
  }
};
export {
  esa_entry_default as default
};
