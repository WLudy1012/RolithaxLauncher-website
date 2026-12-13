const latestSource = 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases/latest'
const listSource = 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases'
const limit = 1024 * 1024
const TAG = /^v\d+(?:\.\d+){1,3}(?:-(?:Beta|Force))?$/

async function readJson(response) {
  if (!response.ok) throw new Error('Upstream HTTP ' + response.status)
  if (!response.body || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Invalid upstream content')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = ''
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) throw new Error('Upstream response too large')
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

/** 从 CNB releases 列表中挑出最新的 Beta（预发布）版本。 */
function pickBetaRelease(list) {
  if (!Array.isArray(list)) throw new Error('Invalid release list')
  const candidates = list.filter((item) => item && !item.draft && item.prerelease === true &&
    typeof item.tag_name === 'string' && TAG.test(item.tag_name))
  if (!candidates.length) throw new Error('No beta release')
  candidates.sort((first, second) => (Date.parse(second.published_at) || 0) - (Date.parse(first.published_at) || 0))
  return candidates[0]
}

async function getRelease({ request, waitUntil }) {
  const beta = new URL(request.url).searchParams.get('channel') === 'beta'
  const cache = globalThis.caches?.default
  const cacheUrl = new URL(beta ? '/api/releases/cnb?channel=beta' : '/api/releases/cnb', request.url)
  const key = new Request(cacheUrl)
  const cached = await cache?.match(key).catch(() => undefined)
  if (cached) return cached

  try {
    const upstream = await fetch(beta ? listSource : latestSource, {
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(beta ? 9_000 : 7_000),
    })
    const payload = await readJson(upstream)
    const release = beta ? pickBetaRelease(payload) : payload
    if (typeof release?.tag_name !== 'string' || !Array.isArray(release.assets)) {
      throw new Error('Invalid release')
    }
    const response = Response.json({
      tag_name: release.tag_name,
      name: release.name,
      published_at: release.published_at,
      draft: release.draft,
      prerelease: release.prerelease,
      assets: release.assets.map((asset) => ({
        name: asset?.name,
        size: asset?.size,
        hash_value: asset?.hash_value,
        brower_download_url: asset?.brower_download_url ?? asset?.browser_download_url,
      })),
    }, { headers: { 'Cache-Control': 'public, max-age=180' } })
    if (cache) waitUntil(cache.put(key, response.clone()).catch(() => {}))
    return response
  } catch (error) {
    console.warn('CNB release metadata:', error instanceof Error ? error.message : 'request failed')
    return Response.json({ error: 'Release metadata unavailable' }, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
}

export async function onRequest(context) {
  const { method } = context.request
  if (!['GET', 'HEAD'].includes(method)) {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD' },
    })
  }
  const response = await getRelease(context)
  return method === 'HEAD' ? new Response(null, response) : response
}
