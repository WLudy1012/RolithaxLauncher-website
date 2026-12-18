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

test('measureSources keeps one value per source and tolerates failures', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls += 1
    if (String(url).includes('github.com')) throw new Error('network down')
    return new Response('ok')
  })

  const result = await measureSources({ cnb: 'v1.9.1-Beta', github: 'v1.9.1-Beta' }, new AbortController().signal, 1)

  assert.equal(calls, 2)
  assert.ok(typeof result.cnb === 'number' && result.cnb >= 0)
  assert.equal(result.github, null)
})

test('probeLatency returns null for unknown providers or missing tags', async () => {
  assert.equal(await probeLatency('unknown', 'v1', new AbortController().signal), null)
  assert.equal(await probeLatency('cnb', '', new AbortController().signal), null)
})

test('a visible HTTP error cannot win the speed test', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 404}))
  assert.equal(await probeLatency('github', 'v1.9.2', new AbortController().signal), null)
})
