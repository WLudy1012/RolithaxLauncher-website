// ESA Functions & Pages edge entry (Aliyun ESA). Replaces the static-asset-only Cloudflare Pages
// setup: runs before assets (esa.jsonc edgeFunctionFirst=true) so it can serve the two release-feed
// API routes, keep the legacy redirects, add the response headers from public/_headers, and hand
// every other request to env.Assets.fetch().
//
// Build: `npm run build` bundles this file (with release-feed.js + src/lib/releases.js) into
// server/esa-entry.bundle.js via scripts/build-esa.mjs — that bundle is the Pages `entry`.
import { serveRelease } from './release-feed.js'

const API = { '/api/releases/cnb': 'cnb', '/api/releases/github': 'github' }
const REDIRECTS = new Map([
  ['/index.html', '/'],
  ['/mobile', '/'],
  ['/mobile.html', '/'],
  ['/download.html', '/download'],
  ['/download/', '/download'],
])
const GOOGLE_VERIFY = '/google308c54d9be376f92'
const GOOGLE_VERIFY_FILE = '/google308c54d9be376f92.html'
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}
const API_TTL_MS = 180_000
const apiCache = new Map()

function toResponse(body, init) {
  return new Response(body, init)
}

/** Per-isolate cache mirroring the old Pages Functions `caches.default` 180 s cache. */
async function handleApi(request, source) {
  const url = new URL(request.url)
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return serveRelease({ request, waitUntil: (promise) => Promise.resolve(promise).catch(() => {}) }, source)
  }
  const probe = url.searchParams.get('probe') === '1'
  const refresh = url.searchParams.get('refresh') === '1'
  const key = source + (url.searchParams.get('channel') === 'beta' ? ':beta' : ':stable')
  if (!probe && !refresh) {
    const hit = apiCache.get(key)
    if (hit && hit.expires > Date.now()) {
      return toResponse(request.method === 'HEAD' ? null : hit.body, { status: hit.status, headers: hit.headers })
    }
  }
  const response = await serveRelease({ request, waitUntil: (promise) => Promise.resolve(promise).catch(() => {}) }, source)
  if (response.status === 200 && !probe && !refresh) {
    const body = await response.clone().text()
    apiCache.set(key, { body, status: 200, headers: [...response.headers], expires: Date.now() + API_TTL_MS })
    if (apiCache.size > 16) apiCache.delete(apiCache.keys().next().value)
  }
  return response
}

function addHeaders(response, extra) {
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(extra)) headers.set(name, value)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

async function handleAssets(request, env, url) {
  let assetRequest = request
  const path = url.pathname
  if (path === GOOGLE_VERIFY || path === GOOGLE_VERIFY_FILE) {
    assetRequest = new Request(new URL(GOOGLE_VERIFY_FILE, url.origin), { method: request.method === 'HEAD' ? 'HEAD' : 'GET' })
  }
  const response = await env.Assets.fetch(assetRequest, { redirect: 'manual' })

  if (response.status === 404) {
    // ESA Pages `notFoundStrategy` is intentionally left unset: the edge function returns the
    // site's own 404 page with status 404 instead of the platform's default page.
    const fallback = await env.Assets.fetch(new Request(new URL('/404.html', url.origin), { method: 'GET' }))
    const headers = new Headers(fallback.headers)
    headers.set('Content-Type', 'text/html; charset=utf-8')
    headers.set('Cache-Control', 'no-store')
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value)
    return new Response(request.method === 'HEAD' ? null : fallback.body, { status: 404, headers })
  }

  const contentType = response.headers.get('content-type') || ''
  const extra = { ...SECURITY_HEADERS }
  if (response.status === 200) {
    if (path === '/' || path === '/download') {
      extra['X-Rolithax-Render'] = 'prerender'
      extra['Cache-Control'] = 'public, max-age=0, must-revalidate'
    } else if (contentType.includes('text/html')) {
      extra['Cache-Control'] = 'public, max-age=0, must-revalidate'
    } else if (path.startsWith('/bundle/')) {
      extra['Cache-Control'] = 'public, max-age=31536000, immutable'
    } else {
      extra['Cache-Control'] = 'public, max-age=0, must-revalidate'
    }
  }
  return addHeaders(response, extra)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/__env') {
      return Response.json({
        envType: typeof env,
        envKeys: env ? Object.keys(env) : null,
        assetsType: typeof env?.Assets,
        envString: env ? JSON.stringify(env).slice(0, 400) : null,
        globalKeys: Object.keys(globalThis).filter((key) => /asset|fetch|env/i.test(key)),
      })
    }
    const source = API[url.pathname]
    if (source) return handleApi(request, source)

    const redirectTarget = REDIRECTS.get(url.pathname)
    if (redirectTarget) {
      return new Response(null, { status: 308, headers: { Location: redirectTarget + url.search } })
    }
    return handleAssets(request, env, url)
  },
}
