import test from 'node:test'
import assert from 'node:assert/strict'
import {
  betaAvailable,
  channelSnapshots,
  compareVersions,
  isNewerBeta,
  syncChannels,
  normalizeRelease,
  fetchRelease,
  preferredSource,
  releaseSnapshots,
} from '../src/lib/releases.js'

test('stable and beta snapshots keep their own verified tags', () => {
  const stable = releaseSnapshots('stable')
  const beta = releaseSnapshots('beta')
  assert.equal(stable.cnb.tag, 'v1.9.4')
  assert.equal(stable.github.tag, 'v1.9.4')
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

test('GitHub beta uses the compact same-site feed and rejects cross-channel results', async t => {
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
  assert.deepEqual(calls, ['https://rolithax.wludy.xyz/api/releases/github?channel=beta'])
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

test('only a Beta ahead of the latest stable release is offered', () => {
  assert.equal(isNewerBeta('v1.9.9-Beta', 'v1.10.0'), false)
  assert.equal(isNewerBeta('v1.10.0-Beta', 'v1.10'), false)
  assert.equal(isNewerBeta('v1.10.0-Beta', 'v1.10.0-Force'), false)
  assert.equal(isNewerBeta('v1.10.0-Beta', 'v1.9.9'), true)
  assert.equal(isNewerBeta('v1.10.0.1-Beta', 'v1.10.0'), true)
  assert.equal(isNewerBeta('v1.11.0', 'v1.10.0'), false)
  assert.equal(betaAvailable({ stable: {}, beta: {} }), false)
})

test('both channels use the newest mirror even across outages and delayed mirror updates', async t => {
  const tags = {
    cnb: { stable: 'v2.1.0', beta: 'v2.3.0-Beta' },
    github: { stable: 'v2.2.0', beta: 'v2.0.0-Beta' },
  }
  t.mock.method(globalThis, 'fetch', async url => {
    const { origin, pathname, searchParams } = new URL(url)
    if (origin !== 'https://rolithax.wludy.xyz') throw new Error('unexpected upstream')
    const beta = searchParams.get('channel') === 'beta'
    const tag = tags[pathname.split('/').at(-1)][beta ? 'beta' : 'stable']
    if (!tag) throw new Error('offline')
    return Response.json({
      tag_name: tag, prerelease: beta, assets: [{ name: 'RolithaxLauncher.apk' }],
    })
  })
  const signal = new AbortController().signal
  const sync = records => syncChannels(records, signal, {
    siteOnly: true, pageUrl: 'https://rolithax.wludy.xyz/',
  })
  const first = await sync(channelSnapshots())
  assert.equal(betaAvailable(first), true)
  tags.cnb.beta = null
  tags.github.stable = 'v2.3.0'
  const second = await sync(first)
  assert.equal(second.beta.cnb.tag, 'v2.3.0-Beta')
  assert.equal(second.beta.cnb.live, false)
  assert.equal(betaAvailable(second), false)
  tags.github.stable = 'v2.0.0'
  tags.cnb.stable = null
  const delayed = await sync(second)
  assert.equal(delayed.stable.github.tag, 'v2.3.0')
  assert.equal(betaAvailable(delayed), false)
  tags.github.beta = 'v2.4.0-Beta'
  assert.equal(betaAvailable(await sync(delayed)), true)
})

test('GitHub beta falls back to a direct request if the compact feed fails', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url)
    if (url.startsWith('https://rolithax.wludy.xyz/')) return new Response(null, { status: 502 })
    return Response.json([{
      tag_name: 'v2.1.0-Beta', prerelease: true, assets: [{ name: 'RolithaxLauncher.apk' }],
    }])
  })
  const beta = await fetchRelease('github', new AbortController().signal, 'https://rolithax.wludy.xyz/', 'beta', true)
  assert.equal(beta.tag, 'v2.1.0-Beta')
  assert.equal(calls.length, 2)
  assert.equal(calls[0], 'https://rolithax.wludy.xyz/api/releases/github?channel=beta&refresh=1')
  assert.equal(new URL(calls[1]).origin, 'https://api.github.com')
})

test('stable results render immediately while a slow beta is pending', async t => {
  const delayed = Promise.withResolvers()
  const firstStable = Promise.withResolvers()
  const previous = channelSnapshots()
  t.mock.method(globalThis, 'fetch', async url => {
    const beta = new URL(url).searchParams.get('channel') === 'beta'
    if (beta) await delayed.promise
    return Response.json({
      tag_name: beta ? 'v2.4.0-Beta' : 'v2.3.0', prerelease: beta,
      assets: [{ name: 'RolithaxLauncher.apk' }],
    })
  })
  const task = syncChannels(previous, new AbortController().signal, {
    pageUrl: 'https://rolithax.wludy.xyz/', siteOnly: true, onUpdate: firstStable.resolve,
  })
  const preview = await firstStable.promise
  assert.equal(preview.stable.cnb.tag, 'v2.3.0')
  assert.equal(preview.beta, previous.beta)
  assert.equal(betaAvailable(preview), false)
  delayed.resolve()
  const current = await task
  assert.deepEqual(globalThis.fetch.mock.calls.map(call => call.arguments[1].priority), ['low', 'low', 'low', 'low'])
  assert.equal(betaAvailable(current), true)
  assert.notEqual(current.stable, previous.stable)
  assert.equal(betaAvailable(preview), false)
})

test('cancelled refresh cannot publish late results or replace the previous records', async t => {
  const controller = new AbortController()
  const previous = channelSnapshots()
  let updates = 0
  t.mock.method(globalThis, 'fetch', async () => {
    controller.abort()
    return Response.json({ tag_name: 'v9.0.0', assets: [{ name: 'RolithaxLauncher.apk' }] })
  })
  const result = await syncChannels(previous, controller.signal, {
    pageUrl: 'https://rolithax.wludy.xyz/', siteOnly: true, onUpdate: () => updates++,
  })
  assert.equal(updates, 0)
  assert.deepEqual(result, previous)
})
