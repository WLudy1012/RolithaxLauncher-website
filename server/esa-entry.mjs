// ESA Functions & Pages edge entry (Aliyun ESA) for the Rolithax Launcher website.
//
// The GitHub Pages build bundles this file (plus release-feed.js + src/lib/releases.js) into
// server/esa-entry.bundle.js; esa.jsonc's `entry` points there. Only the paths listed in
// esa.jsonc `edgeFunctionFirst` reach this function first:
//   - /api/releases/{cnb,github}: release metadata (same logic as the former Cloudflare Functions)
//   - legacy redirects from the old public/_redirects (308, query preserved)
//   - /google308c54d9be376f92(.html): Google Search Console verification, 200 on both URLs
//   - static misses: return the site's own 404 page (bundled from dist/404.html) with status 404
// All other requests are served directly by ESA Pages static assets (with htmlHandling=autoTrailingSlash),
// so the static asset module does not need the (not always available) env.Assets binding.
import { serveRelease } from './release-feed.js'
import NOT_FOUND_HTML from './esa-404.generated.js'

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
const GOOGLE_VERIFY_HTML = 'google-site-verification: google308c54d9be376f92.html'
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}
const API_TTL_MS = 180_000
const apiCache = new Map()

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
    const now = Date.now()
    if (hit && hit.expires > now) {
      const headers = new Headers(hit.headers)
      headers.set('Age', String(Math.max(0, Math.floor((now + API_TTL_MS - hit.expires) / 1000))))
      return new Response(request.method === 'HEAD' ? null : hit.body, { status: hit.status, headers })
    }
  }
  const response = await serveRelease({ request, waitUntil: (promise) => Promise.resolve(promise).catch(() => {}) }, source)
  if (request.method === 'GET' && response.status === 200 && !probe && !refresh) {
    const body = await response.clone().text()
    if (body) apiCache.set(key, { body, status: 200, headers: [...response.headers], expires: Date.now() + API_TTL_MS })
    if (apiCache.size > 16) apiCache.delete(apiCache.keys().next().value)
  }
  return response
}

function notFound(request) {
  return new Response(request.method === 'HEAD' ? null : NOT_FOUND_HTML, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    const source = API[path]
    if (source) return handleApi(request, source)

    const redirectTarget = REDIRECTS.get(path)
    if (redirectTarget) {
      return new Response(null, { status: 308, headers: { Location: redirectTarget + url.search } })
    }

    if (path === GOOGLE_VERIFY || path === GOOGLE_VERIFY_FILE) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
      }
      return new Response(request.method === 'HEAD' ? null : GOOGLE_VERIFY_HTML, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          ...SECURITY_HEADERS,
        },
      })
    }

    // Reached for paths not matched by edgeFunctionFirst that miss the static asset module.
    return notFound(request)
  },
}
