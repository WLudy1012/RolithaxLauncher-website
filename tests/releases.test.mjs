import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compareVersions,
  normalizeRelease,
  fetchRelease,
  preferredSource,
  releaseSnapshots,
} from '../src/lib/releases.js'

test('stable and beta snapshots keep their own verified tags', () => {
  const stable = releaseSnapshots('stable')
  const beta = releaseSnapshots('beta')
  assert.equal(stable.cnb.tag, 'v1.9.2')
  assert.equal(stable.github.tag, 'v1.9.2')
  assert.equal(beta.cnb.tag, 'v1.9.1-Beta')
  assert.equal(beta.github.tag, 'v1.9.1-Beta')
  assert.ok(beta.cnb.assets['RolithaxLauncher.apk'].hash)
  assert.ok(beta.github.assets['RolithaxLauncher-Windows-x64-Setup.exe'].hash)
})

test('beta snapshots preserve channel-specific Android hashes', () => {
  const beta = releaseSnapshots('beta')
  assert.equal(
    beta.cnb.assets['RolithaxLauncher.apk'].hash,
    '66737888ce79b9200096e25b6682c424f3ea209afdcf48a69ad5480d43bcfd04',
  )
  assert.equal(
    beta.github.assets['RolithaxLauncher.apk'].hash,
    '37bbc47ad281b2c81561a5938d7ca4e029fd4843992b6f7d83d03c01266e50fc',
  )
})

test('normalizeRelease accepts beta tags and builds provider download links', () => {
  const release = normalizeRelease({
    tag_name: 'v1.9.1-Beta',
    published_at: '2026-12-13T01:38:20Z',
    draft: false,
    prerelease: true,
    assets: [{ name: 'RolithaxLauncher.apk', size: 100, digest: 'sha256:' + 'a'.repeat(64) }],
  }, 'github')

  assert.equal(release.tag, 'v1.9.1-Beta')
  assert.equal(
    release.assets['RolithaxLauncher.apk'].url,
    'https://github.com/WLudy1012/RolithaxLauncher/releases/download/v1.9.1-Beta/RolithaxLauncher.apk',
  )
})

test('preferredSource tolerates a missing provider', () => {
  assert.equal(preferredSource({ cnb: { tag: 'v1.9.1-Beta' } }), 'cnb')
  assert.equal(preferredSource({ github: { tag: 'v1.9.1-Beta' } }), 'github')
  assert.equal(preferredSource({}), 'github')
  assert.equal(
    preferredSource({ cnb: { tag: 'v1.9.1-Beta' }, github: { tag: 'v1.9.0-Beta' } }),
    'cnb',
  )
})

test('beta versions order after older betas', () => {
  assert.ok(compareVersions('v1.9.1-Beta', 'v1.9.0-Beta') > 0)
  assert.ok(compareVersions('v1.9.1-Beta', 'v1.8.6') > 0)
  assert.equal(compareVersions('v1.9.1-Beta', 'v1.9.1-Beta'), 0)
})

test('prefer a newer version over speed, then use latency to break ties', () => {
  const releases = releaseSnapshots()
  assert.equal(preferredSource(releases, 'cnb'), 'cnb')
  releases.github.tag = 'v1.9.9'
  assert.equal(preferredSource(releases, 'cnb'), 'github')
  releases.cnb.tag = 'v1.9.10'
  assert.equal(preferredSource(releases, 'github'), 'cnb')
})

test('a rate-limited browser falls back to the matching channel on the same site', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url)
    if (url.startsWith('https://api.github.com')) return new Response(null, {status: 403})
    return Response.json({
      tag_name: 'v1.9.1-Beta', prerelease: true,
      assets: [{name: 'RolithaxLauncher.apk', digest: 'sha256:' + 'a'.repeat(64)}],
    })
  })
  const signal = new AbortController().signal
  const page = 'https://rolithax.wludy.xyz/download?channel=beta#windows'
  const beta = await fetchRelease('github', signal, page, 'beta')
  assert.equal(calls.at(-1), 'https://rolithax.wludy.xyz/api/releases/github?channel=beta')
  assert.equal(beta.tag, 'v1.9.1-Beta')
  assert.equal(beta.assets['RolithaxLauncher.apk'].hash, 'a'.repeat(64))
  await assert.rejects(fetchRelease('github', signal, page), /Unexpected release channel/)
})

test('channel changes cancel pending requests without retrying the wrong feed', async t => {
  const controller = new AbortController()
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort()
    throw new Error('aborted')
  })
  await assert.rejects(fetchRelease('github', controller.signal, 'https://rolithax.wludy.xyz/download'), /aborted/)
  assert.equal(mock.mock.callCount(), 1)
})
