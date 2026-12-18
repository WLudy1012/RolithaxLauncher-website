import { APK, compareVersions, releaseSnapshots } from '../src/lib/releases.js'

const providers = {
  cnb: {
    stable: 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases/latest',
    beta: 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases',
    probe: (tag) => `https://cnb.cool/WLudy/RolithaxLauncher/-/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`,
  },
  github: {
    stable: 'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases/latest',
    beta: 'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases?per_page=20',
    probe: (tag) => `https://github.com/WLudy1012/RolithaxLauncher/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`,
  },
}
const limit = 1024 * 1024
const TAG = /^v\d+(?:\.\d+){1,3}(?:-(?:Beta|Force))?$/

async function readText(response) {
  if (!response.ok) throw new Error('Upstream HTTP ' + response.status)
  if (!response.body) throw new Error('Invalid upstream content')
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
    return text + decoder.decode()
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

function pickBetaRelease(list) {
  if (!Array.isArray(list)) throw new Error('Invalid release list')
  const candidates = list.filter((item) => item && !item.draft && item.prerelease === true &&
    typeof item.tag_name === 'string' && TAG.test(item.tag_name) && item.tag_name.endsWith('-Beta'))
  if (!candidates.length) throw new Error('No beta release')
  candidates.sort((first, second) => (Date.parse(second.published_at) || 0) - (Date.parse(first.published_at) || 0))
  return candidates[0]
}

const githubRepo = 'https://github.com/WLudy1012/RolithaxLauncher'

async function githubManifest(beta) {
  const request = {
    headers: { 'Accept-Encoding': 'gzip', 'User-Agent': 'RolithaxLauncher-website' },
    signal: AbortSignal.timeout(4500),
  }
  const feed = await readText(await fetch(githubRepo + '/releases.atom', request))
  const entries = []
  for (const [, entry] of feed.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const link = entry.match(/<link\s[^>]*href="([^"]+)"/)?.[1]
    const prefix = githubRepo + '/releases/tag/'
    if (!link?.startsWith(prefix)) continue
    const tag = link.slice(prefix.length)
    if (!TAG.test(tag) || tag.endsWith('-Beta') !== beta) continue
    const date = entry.match(/<updated>([^<]+)<\/updated>/)?.[1]
    if (Number.isFinite(Date.parse(date))) entries.push({ tag, date })
  }
  if (!entries.length) throw new Error('No matching GitHub release')
  const { tag, date } = entries.sort((a, b) => compareVersions(b.tag, a.tag))[0]
  const manifest = await readText(await fetch(providers.github.probe(tag), request))
  const previous = releaseSnapshots(beta ? 'beta' : 'stable').github
  const assets = []
  for (const line of manifest.split(/\r?\n/)) {
    const match = /^([a-f0-9]{64}) \*? ?([\w.-]+)$/i.exec(line)
    if (!match) continue
    const [, digest, name] = match
    const old = previous.assets[name]
    const size = previous.tag === tag && old?.hash === digest ? old.size : null
    assets.push({ name, size, digest })
  }
  if (!assets.some(asset => asset.name === APK.current)) throw new Error('Incomplete GitHub manifest')
  assets.push({ name: 'SHA256SUMS.txt', size: new TextEncoder().encode(manifest).length })
  return { tag_name: tag, published_at: date, prerelease: beta, assets }
}

async function upstreamRelease(source, beta) {
  try {
    const response = await fetch(providers[source][beta ? 'beta' : 'stable'], {
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip', 'User-Agent': 'RolithaxLauncher-website' },
      redirect: 'manual',
      signal: AbortSignal.timeout(source === 'github' ? (beta ? 4000 : 2000) : (beta ? 9000 : 7000)),
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Invalid release API response ' + response.status)
    }
    const payload = JSON.parse(await readText(response))
    return beta ? pickBetaRelease(payload) : payload
  } catch (error) {
    if (source !== 'github') throw error
    return githubManifest(beta)
  }
}

async function getRelease({ request, waitUntil }, source) {
  const requestUrl = new URL(request.url)
  const beta = requestUrl.searchParams.get('channel') === 'beta'
  const refresh = requestUrl.searchParams.get('refresh') === '1'
  const cache = globalThis.caches?.default
  const cacheUrl = new URL('/api/releases/' + source, request.url)
  if (beta) cacheUrl.searchParams.set('channel', 'beta')
  const key = new Request(cacheUrl)
  const cached = refresh ? undefined : await cache?.match(key).catch(() => undefined)
  if (cached) return cached

  try {
    const release = await upstreamRelease(source, beta)
    if (!TAG.test(release?.tag_name) || !Array.isArray(release.assets) || release.draft ||
        !!release.prerelease !== beta || release.tag_name.endsWith('-Beta') !== beta) {
      throw new Error('Invalid release')
    }
    const response = Response.json({
      tag_name: release.tag_name,
      name: release.name,
      body: source === 'github' ? release.body : undefined,
      published_at: release.published_at,
      draft: release.draft,
      prerelease: release.prerelease,
      assets: release.assets.map((asset) => ({
        name: asset?.name,
        size: asset?.size,
        hash_value: asset?.hash_value,
        digest: asset?.digest,
        brower_download_url: asset?.brower_download_url ?? asset?.browser_download_url,
      })),
    }, { headers: { 'Cache-Control': refresh ? 'no-store' : 'public, max-age=180' } })
    if (cache && !refresh) waitUntil(cache.put(key, response.clone()).catch(() => {}))
    return response
  } catch (error) {
    console.warn(source, 'release metadata', error instanceof Error ? error.message : 'request failed')
    return Response.json({ error: 'Release metadata unavailable' }, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
}

/**
 * 服务端测速：HEAD/GET 一个很小的 SHA256SUMS.txt，返回真实上游状态与耗时。
 * 浏览器 no-cors 探测无法区分 403/404 与成功，必须由同源 Function 做带状态码的探测。
 */
async function probeRelease(source, tag) {
  if (!TAG.test(tag)) {
    return Response.json({ ok: false, error: 'Invalid tag' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }
  const started = performance.now()
  try {
    const upstream = await fetch(providers[source].probe(tag), {
      headers: { 'User-Agent': 'RolithaxLauncher-website', Accept: 'text/plain' },
      redirect: 'follow',
      signal: AbortSignal.timeout(4_000),
    })
    const latencyMs = Math.max(0, Math.round(performance.now() - started))
    const status = upstream.status
    await upstream.body?.cancel().catch(() => {})
    if (!upstream.ok) {
      return Response.json({ ok: false, source, tag, status, latencyMs }, {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
    return Response.json({ ok: true, source, tag, status, latencyMs }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.warn(source, 'release probe', error instanceof Error ? error.message : 'request failed')
    return Response.json({ ok: false, source, tag, error: 'Probe failed' }, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
}

export async function serveRelease(context, source) {
  const { method } = context.request
  if (!['GET', 'HEAD'].includes(method)) {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD' },
    })
  }
  const url = new URL(context.request.url)
  if (url.searchParams.get('probe') === '1') {
    const response = await probeRelease(source, url.searchParams.get('tag') ?? '')
    return method === 'HEAD' ? new Response(null, response) : response
  }
  const response = await getRelease(context, source)
  return method === 'HEAD' ? new Response(null, response) : response
}
