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
    if (String(url).includes('/api/releases/github')) throw new Error('network down')
    return Response.json({ ok: true, latencyMs: 12 })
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

test('probeLatency uses the same-origin status-aware Function probe', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url))
    return Response.json({ ok: true, source: 'cnb', tag: 'v1.9.2', latencyMs: 42 })
  })
  assert.equal(await probeLatency('cnb', 'v1.9.2', new AbortController().signal), 42)
  const url = new URL(calls[0])
  assert.equal(url.origin, 'https://rolithax.wludy.xyz')
  assert.equal(url.pathname, '/api/releases/cnb')
  assert.equal(url.searchParams.get('probe'), '1')
  assert.equal(url.searchParams.get('tag'), 'v1.9.2')
})

test('a visible HTTP error cannot win the speed test', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 404}))
  assert.equal(await probeLatency('github', 'v1.9.2', new AbortController().signal), null)
})

test('an unsuccessful Function probe (including 403/404/502) cannot win', async t => {
  let call = 0
  t.mock.method(globalThis, 'fetch', async () => {
    call += 1
    return call === 1
      ? Response.json({ ok: false, status: 404 }, { status: 502 })
      : Response.json({ ok: false, status: 404 })
  })
  assert.equal(await probeLatency('github', 'v1.9.2', new AbortController().signal), null)
  assert.equal(await probeLatency('cnb', 'v1.9.2', new AbortController().signal), null)
})
