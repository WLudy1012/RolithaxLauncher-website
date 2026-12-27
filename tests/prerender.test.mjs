import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { betaAvailable, channelSnapshots } from '../src/lib/releases.js'
import { onRequest } from '../functions/api/releases/cnb.js'
import { onRequest as github } from '../functions/api/releases/github.js'

test('built pages contain complete content, metadata and hydration assets', async () => {
  const showBeta = betaAvailable(channelSnapshots())
  for (const [file, path] of [['index', '/'], ['download', '/download']]) {
    const html = await readFile(`dist/${file}.html`, 'utf8')
    assert.match(html, /<h1[^>]*>/)
    assert.doesNotMatch(html, /<script[^>]*src="[^"]*theme\.js"|<link rel="stylesheet"/)
    assert.match(html, /<script>[^<]*rolithax-theme/)
    assert.match(html, /<style>[^<]*@font-face/)
    assert.match(html, /Rolithax/)
    assert.match(html, /Rolithax开发加beta群/)
    assert.match(html, /879067574/)
    assert.match(html, /<footer\b[^>]*>[\s\S]*?<a href="https:\/\/beian\.miit\.gov\.cn\/"[^>]*>苏ICP备2026091149号<\/a>/)
    assert.match(html, /id="community"/)
    assert.doesNotMatch(html, /<!--app-html-->|<div id="app"[^>]*><\/div>/)
    assert.ok(html.includes(`rel="canonical" href="https://rolithax.wludy.xyz${path}"`))
    assert.match(html, /<script type="module"[^>]*src="[^"]*bundle\//)
    if (file === 'index') {
      assert.match(html, /<source type="image\/avif"[^>]*island-680\.avif 680w/)
      assert.match(html, /android-instances-414\.webp 414w/)
      assert.doesNotMatch(html, /<img[^>]*\.png"/)
      assert.match(html, /class="home-loader"/)
      assert.equal(html.includes('href="/download?channel=beta"'), showBeta)
      assert.equal(html.includes('查看 Beta 版'), showBeta)
      assert.match(html, /你可能想问/)
      for (const title of ['MSLX Daemon', 'MCSL Future', 'MCSManager 10', 'Pterodactyl', 'Rolithax Schema']) {
        assert.ok(html.includes(title))
      }
      assert.match(html, /Android/)
      assert.match(html, /Windows/)
    } else {
      assert.match(html, /RolithaxLauncher\.apk/)
      assert.match(html, /SHA-256/)
      assert.match(html, /发布快照/)
      assert.doesNotMatch(html, /class="home-loader"/)
      assert.equal(html.includes('发布渠道'), showBeta)
      assert.equal(html.includes('name="release-channel" value="beta"'), showBeta)
      assert.equal(html.includes('切换 Beta'), showBeta)
      assert.match(html, /自动选择/)
    }
  }
})

test('only the release API can invoke a Function; no runtime renderer is published', async () => {
  const routes = JSON.parse(await readFile('dist/_routes.json', 'utf8'))
  assert.deepEqual(routes.include, ['/api/releases/cnb', '/api/releases/github'])
  assert.deepEqual(routes.exclude, [])
  await assert.rejects(access('dist/_worker.js'), { code: 'ENOENT' })
  await assert.rejects(access('dist/render.js'), { code: 'ENOENT' })
})

test('legacy pages, redirects, preview indexing and 404 remain available as static assets', async () => {
  assert.equal(await readFile('dist/mobile.html', 'utf8'), await readFile('dist/index.html', 'utf8'))
  const redirects = await readFile('dist/_redirects', 'utf8')
  for (const line of [
    '/index.html / 308', '/mobile / 308', '/mobile.html / 308',
    '/download.html /download 308', '/download/ /download 308',
  ]) assert.ok(redirects.includes(line))
  assert.match(await readFile('dist/_headers', 'utf8'), /https:\/\/:project\.pages\.dev\/\*\s+X-Robots-Tag: noindex/)
  assert.match(await readFile('dist/404.html', 'utf8'), /页面不存在/)
})

test('release API preserves GET, HEAD and method restrictions', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ tag_name: 'v1.0.0', assets: [] }))
  for (const method of ['GET', 'HEAD', 'POST']) {
    const response = await onRequest({
      request: new Request('https://rolithax.wludy.xyz/api/releases/cnb', { method }),
      waitUntil() {},
    })
    assert.equal(response.status, method === 'POST' ? 405 : 200)
    if (method === 'HEAD') assert.equal(await response.text(), '')
    if (method === 'GET') assert.equal((await response.json()).tag_name, 'v1.0.0')
    if (method === 'POST') assert.equal(response.headers.get('allow'), 'GET, HEAD')
  }
})

test('release API serves the newest beta from the CNB release list', async (t) => {
  const release = (tag, prerelease, published) => ({
    tag_name: tag,
    published_at: published,
    draft: false,
    prerelease,
    assets: [{ name: 'RolithaxLauncher.apk', size: 1, hash_value: 'b'.repeat(64) }],
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json([
    release('v1.8.6', false, '2026-11-28T14:54:10Z'),
    release('v1.9.0-Beta', true, '2026-12-14T00:20:38Z'),
    release('v1.9.1-Beta', true, '2026-12-13T01:41:05Z'),
  ]))
  const response = await onRequest({
    request: new Request('https://rolithax.wludy.xyz/api/releases/cnb?channel=beta'),
    waitUntil() {},
  })
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.tag_name, 'v1.9.1-Beta')
  assert.equal(payload.prerelease, true)
  assert.equal(payload.assets[0].hash_value, 'b'.repeat(64))
})

test('GitHub fallback uses fixed endpoints, forwards hashes, and separates cache keys', async (t) => {
  const storage = new Map()
  const calls = []
  const previous = globalThis.caches
  globalThis.caches = { default: {
    match: async key => storage.get(key.url)?.clone(),
    put: async (key, response) => storage.set(key.url, response),
  } }
  t.after(() => { globalThis.caches = previous })
  const asset = { name: 'RolithaxLauncher.apk', digest: 'sha256:' + 'b'.repeat(64) }
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url)
    const stable = {tag_name: 'v1.9.2', prerelease: false, assets: [asset]}
    const beta = {tag_name: 'v1.9.3-Beta', prerelease: true, assets: [asset]}
    return Response.json(url.endsWith('/latest') ? stable : [stable, beta])
  })
  const run = (query, method = 'GET') => github({
    request: new Request('https://rolithax.wludy.xyz/api/releases/github' + query, {method}),
    waitUntil() {},
  })
  assert.equal((await run('', 'POST')).status, 405)
  assert.equal((await (await run('?upstream=other')).json()).tag_name, 'v1.9.2')
  const beta = await (await run('?channel=beta')).json()
  assert.equal(beta.tag_name, 'v1.9.3-Beta')
  assert.equal(beta.assets[0].digest, asset.digest)
  assert.equal(await (await run('', 'HEAD')).text(), '')
  assert.deepEqual(calls, [
    'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases/latest',
    'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases?per_page=20',
  ])
})

test('share art, responsive illustrations and the Google verification file are published', async () => {
  for (const name of ['rolithax-share.png', 'island.webp', 'island-small.webp', 'space-grotesk.woff2']) {
    await access('dist/assets/' + name)
  }
  const verification = 'google308c54d9be376f92.html'
  assert.deepEqual(await readFile('dist/' + verification), await readFile('public/' + verification))
  assert.ok((await readFile('dist/_redirects', 'utf8')).includes('/' + verification + ' /google308c54d9be376f92 200'))
})

test('edge diagnostics still report upstream status independently of browser selection', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url))
    return new Response('SHA256SUMS', { status: 200 })
  })
  const response = await github({
    request: new Request('https://rolithax.wludy.xyz/api/releases/github?probe=1&tag=v1.9.2'),
    waitUntil() {},
  })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.source, 'github')
  assert.equal(payload.tag, 'v1.9.2')
  assert.ok(payload.latencyMs >= 0)
  assert.deepEqual(calls, ['https://github.com/WLudy1012/RolithaxLauncher/releases/download/v1.9.2/SHA256SUMS.txt'])
})

test('probe fails closed on upstream 403/404 and rejects unsafe tags', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('missing', { status: 404 }))
  const failed = await onRequest({
    request: new Request('https://rolithax.wludy.xyz/api/releases/cnb?probe=1&tag=v1.9.2'),
    waitUntil() {},
  })
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).ok, false)

  const invalid = await onRequest({
    request: new Request('https://rolithax.wludy.xyz/api/releases/cnb?probe=1&tag=../../etc/passwd'),
    waitUntil() {},
  })
  assert.equal(invalid.status, 400)
})
