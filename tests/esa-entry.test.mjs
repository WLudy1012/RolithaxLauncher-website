import assert from 'node:assert/strict'
import { test } from 'node:test'
import edge from '../server/esa-entry.bundle.js'

const request = (path, method = 'GET') =>
  edge.fetch(new Request('https://example.invalid' + path, { method }))

test('a cold HEAD cannot populate the ESA release cache with an empty body', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const data = { tag_name: 'v1.2.3', assets: [] }
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  const path = '/api/releases/cnb'

  const head = await request(path, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  assert.equal((await (await request(path)).json()).tag_name, data.tag_name)
  assert.equal(upstream.mock.callCount(), 2)

  now += 60_000
  const cached = await request(path, 'HEAD')
  assert.equal(cached.body, null)
  assert.equal(cached.headers.get('age'), '60')
  assert.equal((await (await request(path)).json()).tag_name, data.tag_name)
  assert.equal(upstream.mock.callCount(), 2)
  assert.equal((await request(path, 'POST')).status, 405)
  assert.equal((await request(path + '?probe=1&tag=bad')).status, 400)
  assert.equal(upstream.mock.callCount(), 2)

  data.tag_name = 'v1.2.4'
  const fresh = await request(path + '?refresh=1')
  assert.equal(fresh.headers.get('cache-control'), 'no-store')
  assert.equal((await fresh.json()).tag_name, data.tag_name)
  now += 120_001
  assert.equal((await (await request(path)).json()).tag_name, data.tag_name)
  assert.equal(upstream.mock.callCount(), 4)
})

test('ESA keeps stable and beta metadata separate and preserves old download links', async t => {
  const stable = { tag_name: 'v1.2.3', assets: [] }
  const beta = { tag_name: 'v1.2.4-Beta', assets: [], prerelease: true }
  const upstream = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).hostname, 'api.github.com')
    return Response.json(url.includes('/latest') ? stable : [beta])
  })
  const path = '/api/releases/github'
  for (const suffix of ['', '?channel=beta', '', '?channel=beta']) {
    const response = await request(path + suffix)
    assert.equal((await response.json()).tag_name, suffix ? beta.tag_name : stable.tag_name)
  }
  assert.equal(upstream.mock.callCount(), 2)
  const redirect = await request('/download.html?channel=beta&via=test')
  assert.equal(redirect.status, 308)
  assert.equal(redirect.headers.get('location'), '/download?channel=beta&via=test')
  const missing = await request('/api/releases/unknown')
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('cache-control'), 'no-store')
  assert.match(await missing.text(), /Rolithax/)
  assert.equal(upstream.mock.callCount(), 2)
})
