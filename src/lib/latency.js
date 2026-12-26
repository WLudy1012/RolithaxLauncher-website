import { PROVIDERS, TAG } from './releases.js'

const sources = Object.keys(PROVIDERS)
let sequence = 0

export async function probeLatency(source, tag, signal, timeoutMs = 5000) {
  if (!sources.includes(source) || !TAG.test(tag) || signal.aborted || typeof document === 'undefined') return null

  // no-cors fetch 会把跨域 404 也视为完成。用浏览器的预取事件判定小文件是否加载成功。
  const link = document.createElement('link')
  try {
    if (!link.relList?.supports?.('prefetch')) return null
  } catch {
    return null
  }
  link.rel = 'prefetch'
  link.as = 'fetch'
  link.referrerPolicy = 'no-referrer'
  const url = new URL(PROVIDERS[source].releases + '/download/' + tag + '/SHA256SUMS.txt')
  url.searchParams.set('probe', Date.now() + '-' + ++sequence)
  link.href = url.href

  return new Promise(resolve => {
    const cancel = () => finish(null)
    const timer = setTimeout(cancel, timeoutMs)
    function finish(value) {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      link.onload = link.onerror = null
      link.remove()
      resolve(value)
    }
    signal.addEventListener('abort', cancel, { once: true })
    link.onerror = cancel
    const start = performance.now()
    link.onload = () => finish(Math.round(performance.now() - start))
    try {
      document.head.append(link)
    } catch {
      cancel()
    }
  })
}

export async function measureSources(tags, signal, onSample) {
  const rounds = 2
  const results = await Promise.all(sources.map(async source => {
    const samples = []
    for (let round = 0; round < rounds && !signal.aborted; round++) {
      const latency = await probeLatency(source, tags[source], signal)
      if (latency === null) break
      samples.push(latency)
      if (!signal.aborted && samples.length === 1) onSample?.(source, latency)
    }
    const total = samples.reduce((sum, ms) => sum + ms, 0)
    return [source, !signal.aborted && samples.length ? Math.round(total / samples.length) : null]
  }))
  return Object.fromEntries(results)
}

export function fastestSource(latencies) {
  const available = sources.filter((source) => {
    const value = latencies?.[source]
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
  })
  if (!available.length) return null
  return available.sort((first, second) => latencies[first] - latencies[second])[0]
}
