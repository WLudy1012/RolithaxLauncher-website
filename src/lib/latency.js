export const SOURCES = ['cnb', 'github']

const PROBE = {
  cnb: (tag) => `https://cnb.cool/WLudy/RolithaxLauncher/-/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`,
  github: (tag) => `https://github.com/WLudy1012/RolithaxLauncher/releases/download/${encodeURIComponent(tag)}/SHA256SUMS.txt`,
}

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
 * 测量某个下载源的真实延迟：请求该版本的小体积 SHA256SUMS.txt，
 * 覆盖 CDN 重定向链路。no-cors 只用于测时间，不读取内容，也不会被跨域响应拦截。
 */
export async function probeLatency(source, tag, signal, timeoutMs = 4000) {
  if (!PROBE[source] || !tag) return null
  const request = withTimeout(signal, timeoutMs)
  try {
    const started = performance.now()
    const response = await fetch(PROBE[source](tag), {
      mode: 'no-cors',
      cache: 'no-store',
      redirect: 'follow',
      signal: request.signal,
    })
    if (response.type !== 'opaque' && !response.ok) return null
    const elapsed = performance.now() - started
    return Number.isFinite(elapsed) && elapsed >= 0 ? Math.round(elapsed) : null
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
