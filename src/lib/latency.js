export const SOURCES = ['cnb', 'github']

const PROBE_BASE = typeof window !== 'undefined' ? window.location.origin : 'https://rolithax.wludy.xyz'

function withTimeout(signal, timeoutMs) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal.aborted) abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, timeoutMs)
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    },
  }
}

/**
 * 通过同源 Pages Function 探测某个下载源：服务端请求该版本的小体积 SHA256SUMS.txt，
 * 返回真实 HTTP 状态与耗时。跨域 no-cors 的 opaque 响应无法区分 403/404 与成功，不能用于选源。
 */
export async function probeLatency(source, tag, signal, timeoutMs = 5000) {
  if (!SOURCES.includes(source) || !tag) return null
  const request = withTimeout(signal, timeoutMs)
  try {
    const url = new URL(`/api/releases/${source}`, PROBE_BASE)
    url.searchParams.set('probe', '1')
    url.searchParams.set('tag', tag)
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: request.signal,
    })
    if (!response.ok) return null
    const result = await response.json()
    if (!result?.ok || typeof result.latencyMs !== 'number' || !Number.isFinite(result.latencyMs) || result.latencyMs < 0)
      return null
    return Math.round(result.latencyMs)
  } catch {
    return null
  } finally {
    request.dispose()
  }
}

export async function measureSources(tags, signal, rounds = 2) {
  const samples = { cnb: [], github: [] }
  for (let round = 0; round < rounds; round++) {
    await Promise.all(SOURCES.map(async source => {
      const latency = await probeLatency(source, tags?.[source], signal)
      if (latency !== null) samples[source].push(latency)
    }))
    if (signal.aborted) return { cnb: null, github: null }
  }
  return {
    cnb: samples.cnb.length ? Math.min(...samples.cnb) : null,
    github: samples.github.length ? Math.min(...samples.github) : null,
  }
}

/** 选择延迟最低且可用的来源；都失败返回 null，由页面回退到默认来源。 */
export function fastestSource(latencies) {
  const available = SOURCES.filter((source) => {
    const value = latencies?.[source]
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
  })
  if (!available.length) return null
  return available.sort((first, second) => latencies[first] - latencies[second])[0]
}
