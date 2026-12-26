import test from 'node:test'
import assert from 'node:assert/strict'
import { fastestSource, measureSources, probeLatency } from '../src/lib/latency.js'

test('fastestSource picks the lowest available latency', () => {
  assert.equal(fastestSource({ cnb: 120, github: 480 }), 'cnb')
  assert.equal(fastestSource({ cnb: 900, github: 180 }), 'github')
})

test('fastestSource ignores unavailable or invalid samples', () => {
  assert.equal(fastestSource({ cnb: null, github: 240 }), 'github')
  assert.equal(fastestSource({ cnb: 150, github: null }), 'cnb')
  assert.equal(fastestSource({ cnb: Number.NaN, github: -1 }), null)
  assert.equal(fastestSource({}), null)
  assert.equal(fastestSource(null), null)
})

function browser(t, load, supported = true) {
  const links = []
  const previous = globalThis.document
  globalThis.document = {
    createElement: type => ({
      type,
      relList: { supports: rel => supported && rel === 'prefetch' },
      remove() { this.removed = true },
    }),
    head: {
      append(link) {
        links.push(link)
        load(link)
      },
    },
  }
  t.after(() => { globalThis.document = previous })
  return links
}

test('browser requests both mirrors directly and ignores fast failures', async t => {
  const links = browser(t, link => {
    if (link.href.startsWith('https://github.com/')) link.onerror()
    else link.onload()
  })
  const signal = new AbortController().signal
  const result = await measureSources({ cnb: 'v1.9.3', github: 'v1.9.3' }, signal)
  assert.equal(fastestSource(result), 'cnb')
  assert.equal(result.github, null)
  assert.equal(links.length, 3)
  assert.equal(new Set(links.map(link => link.href)).size, 3)
  assert.deepEqual(links.slice(0, 2).map(link => link.href.split('?')[0]), [
    'https://cnb.cool/WLudy/RolithaxLauncher/-/releases/download/v1.9.3/SHA256SUMS.txt',
    'https://github.com/WLudy1012/RolithaxLauncher/releases/download/v1.9.3/SHA256SUMS.txt',
  ])
  for (const link of links) {
    assert.equal(link.type, 'link')
    assert.equal(link.rel, 'prefetch')
    assert.equal(link.referrerPolicy, 'no-referrer')
    assert.equal(link.removed, true)
    assert.equal(link.onload, null)
  }
})

test('timings come from the browser clock and average both samples', async t => {
  let now = 500
  t.mock.method(performance, 'now', () => now)
  const delays = [320, 140]
  browser(t, link => {
    now += delays.shift()
    link.onload()
  })
  const result = await measureSources({ cnb: 'v1.9.4-Beta' }, new AbortController().signal)
  assert.deepEqual(result, { cnb: 230, github: null })
})

test('the first local sample is available before a slower source settles', async t => {
  const links = browser(t, () => {})
  const controller = new AbortController()
  const samples = []
  const pending = measureSources({ cnb: 'v1.9.3', github: 'v1.9.3' }, controller.signal,
    (source, ms) => samples.push([source, ms]))
  links[0].onload()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(samples.length, 1)
  assert.equal(samples[0][0], 'cnb')
  assert.ok(samples[0][1] >= 0)
  controller.abort()
  await pending
  assert.equal(samples.length, 1)
})

test('timeouts and channel changes remove probes and discard incomplete measurements', async t => {
  const links = browser(t, () => {})
  const controller = new AbortController()
  assert.equal(await probeLatency('github', 'v1.9.3', controller.signal, 5), null)
  const pending = measureSources({ cnb: 'v1.9.3', github: 'v1.9.3' }, controller.signal)
  controller.abort()
  assert.deepEqual(await pending, { cnb: null, github: null })
  assert.equal(links.length, 3)
  assert.ok(links.every(link => link.removed))
})

test('unsupported browsers never substitute a server timing', async t => {
  const links = browser(t, () => {}, false)
  const signal = new AbortController().signal
  assert.equal(await probeLatency('cnb', 'v1.9.3', signal), null)
  assert.equal(links.length, 0)
})

test('blocked prefetch never breaks source selection or leaks a probe', async t => {
  const links = browser(t, link => {
    if (link.href.startsWith('https://github.com/')) throw new Error('blocked')
    link.onload()
  })
  const result = await measureSources({ cnb: 'v1.9.3', github: 'v1.9.3' }, new AbortController().signal)
  assert.equal(fastestSource(result), 'cnb')
  assert.equal(result.github, null)
  assert.ok(links.every(link => link.removed && !link.onload && !link.onerror))
})

test('unknown providers and invalid tags never start a request', async t => {
  const links = browser(t, () => {})
  const signal = new AbortController().signal
  assert.equal(await probeLatency('unknown', 'v1.9.3', signal), null)
  assert.equal(await probeLatency('cnb', '', signal), null)
  assert.equal(await probeLatency('cnb', 'v1.9.3?other', signal), null)
  assert.equal(links.length, 0)
})
