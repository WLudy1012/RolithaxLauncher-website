import test from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../functions/api/releases/github.js'
import { APK, normalizeRelease, releaseSnapshots } from '../src/lib/releases.js'

const repo = 'https://github.com/WLudy1012/RolithaxLauncher'
const download = (channel) => onRequest({
  request: new Request('https://rolithax.wludy.xyz/api/releases/github?channel=' + channel),
  waitUntil() {},
})

for (const channel of ['stable', 'beta']) {
  test('when the GitHub API is down, use the ' + channel + ' feed entry and its own hashes', async t => {
    const current = releaseSnapshots(channel).github
    const entry = (url) => '<entry><updated>2026-12-13T03:02:31Z</updated><link href="' + url + '"/></entry>'
    const xml = '<feed>' + ['v1.8.2', 'v1.9.1-Beta', 'v1.9.2', 'v1.9.3', 'v9.0/extra'].map(tag =>
      entry(repo + '/releases/tag/' + tag)).join('') + entry('https://example.com/releases/tag/v9.9.9') + '</feed>'
    const apk = current.assets[APK.current]
    const calls = []
    t.mock.method(globalThis, 'fetch', async url => {
      calls.push(url)
      if (url.startsWith('https://api.github.com')) return new Response(null, { status: 403 })
      if (url.endsWith('.atom')) return new Response(xml)
      return new Response(apk.hash + ' *' + APK.current + '\r\n' + 'a'.repeat(64) + '  jre8-universal.tar.xz\n')
    })
    const result = await download(channel)
    assert.equal(result.status, 200)
    const data = normalizeRelease(await result.json(), 'github')
    assert.equal(data.tag, current.tag)
    assert.equal(calls.at(-1), repo + '/releases/download/' + current.tag + '/SHA256SUMS.txt')
    assert.deepEqual(data.assets[APK.current], apk)
    assert.equal(data.assets['jre8-universal.tar.xz'].size, null)
    assert.equal(data.assets['jre8-universal.tar.xz'].hash, 'a'.repeat(64))
    assert.ok(data.assets['SHA256SUMS.txt'])
  })
}
