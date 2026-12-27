export const TAG = /^v\d+(?:\.\d+){1,3}(?:-(?:Beta|Force))?$/
const RUNTIME = /^jre(\d+)-[\w.-]+\.tar\.(?:xz|gz)$/i
const SHA256 = /^[a-f0-9]{64}$/i
const GITHUB_RELEASES = 'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases?per_page=20'

export const APK = {
  current: 'RolithaxLauncher.apk',
  full: 'app-release.apk',
  lite: 'app-release-lite.apk',
}

export const DESKTOP = {
  windows: 'RolithaxLauncher-Windows-x64-Setup.exe',
  linux: 'RolithaxLauncher-Linux.tar.gz',
}

export const PROVIDERS = {
  cnb: {
    name: 'CNB',
    releases: 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases',
    latest: 'https://cnb.cool/WLudy/RolithaxLauncher/-/releases/latest',
  },
  github: {
    name: 'GitHub',
    releases: 'https://github.com/WLudy1012/RolithaxLauncher/releases',
    latest: 'https://api.github.com/repos/WLudy1012/RolithaxLauncher/releases/latest',
  },
}

export const CHANNELS = {
  stable: {
    label: '稳定版',
    name: '正式版',
    hint: '经过完整发布流程的正式版本，适合日常使用。',
  },
  beta: {
    label: 'Beta',
    name: '测试版',
    hint: '测试版本可能不稳定，用于提前体验新功能并反馈问题。',
  },
}

export const DESKTOP_BUILDS = 'https://github.com/WLudy1012/RolithaxLauncher/actions/workflows/desktop.yml'

const runtimes = [
  ['jre8-universal.tar.xz', 9540292, '150072cfa1d9e037c31e4bf9770aa5470ae46d0bfefd366b7ce5b2f940ede3f3'],
  ['jre8-arm64-bin.tar.xz', 4347796, 'deed9083a1047af1afaf2d7f1a2de4ae39fadf62c52881f075793e80274956cf'],
  ['jre8-x86_64-bin.tar.xz', 6182832, '37c3f7214ce3086575d7210baa25aee130d8db28c57739f598d24dfbfff32612'],
  ['jre17-arm64-20210825-release.tar.xz', 38065004, 'c64583ac2e0ec8857e43456fa9adcf482c6a8e454a7133173bf15692d2478b8d'],
  ['jre17-x86_64-20210825-release.tar.xz', 39230848, 'ebbdf75ab864a83671a108032c30e67174f79cc19596cfc1d7bfb71be26b6e71'],
  ['jre21-arm64-20260223-release.tar.xz', 29922352, 'd055fc953771e6cfd2206ef770ca675d69b5e4cfd9f3f1e6820ba5820c3cc1dc'],
  ['jre25-arm64-20260223-release.tar.xz', 39109820, '0fdf6d19fe66ea61c12caa24bd655227ddb0d7d9c16c0f13281a7c2878635286'],
]

export function runtimeVersion(assetName) {
  return Number(RUNTIME.exec(assetName)?.[1]) || null
}

const knownPackages = new Set([...Object.values(APK), ...Object.values(DESKTOP), 'SHA256SUMS.txt'])

function isKnownAsset(name) {
  return knownPackages.has(name) || RUNTIME.test(name)
}

function normalizeHash(value) {
  const hash = typeof value === 'string' ? value.trim().replace(/^sha256:/i, '') : ''
  return SHA256.test(hash) ? hash.toLowerCase() : null
}

function readReleaseNotesHashes(notes) {
  const hashes = new Map()
  if (typeof notes !== 'string') return hashes
  for (const line of notes.split(/\r?\n/)) {
    if (!line.trimStart().startsWith('|')) continue
    const [name, ...columns] = line.split('|').slice(1).map((value) => value.trim().replace(/^`|`$/g, ''))
    if (!isKnownAsset(name)) continue
    const hash = columns.map(normalizeHash).find(Boolean)
    if (hash) hashes.set(name, hash)
  }
  return hashes
}

export function normalizeRelease(payload, source) {
  const provider = PROVIDERS[source]
  const tag = payload?.tag_name
  if (!provider || typeof tag !== 'string' || !TAG.test(tag) || payload.draft || !Array.isArray(payload.assets)) {
    throw new Error('Invalid public release')
  }

  const hashes = readReleaseNotesHashes(payload.body)
  const assets = Object.create(null)
  for (const asset of payload.assets) {
    if (!asset || !isKnownAsset(asset.name)) continue
    assets[asset.name] = {
      name: asset.name,
      size: Number.isSafeInteger(asset.size) && asset.size > 0 ? asset.size : null,
      hash: normalizeHash(asset.digest) || normalizeHash(asset.hash_value) || hashes.get(asset.name) || null,
      url: provider.releases + '/download/' + encodeURIComponent(tag) + '/' + encodeURIComponent(asset.name),
    }
  }
  if (!Object.values(APK).some((name) => assets[name])) throw new Error('No Android packages in release')

  return {
    tag,
    publishedAt: typeof payload.published_at === 'string' ? payload.published_at : null,
    releaseUrl: provider.releases + '/tag/' + encodeURIComponent(tag),
    assets,
  }
}

const stableSnapshots = {
  cnb: {
    tag: 'v1.9.4',
    publishedAt: '2026-12-27T00:24:37Z',
    assets: [
      ['RolithaxLauncher.apk', 15048525, '8bd0f424d5c31fb8dabc8239089c2224e258a4f866518e812c3247f106ac0219'],
      [DESKTOP.windows, 68539221, 'bd7787391314a382a8d88c16c51336d85d0f7429d2b7adaf61e715cc8f976c3b'],
      [DESKTOP.linux, 81774297, 'b40fd16699512c39e96dac370d83e6f62edf3271674608aa76c0f90a6056ea2a'],
      ...runtimes,
      ['SHA256SUMS.txt', 761, '3077c3a2743a6caef4a5144c902fcd2d9c5fc601cb90ef9d095aaa1611256fce'],
    ],
  },
  github: {
    tag: 'v1.9.4',
    publishedAt: '2026-12-27T00:16:49Z',
    assets: [
      ['RolithaxLauncher.apk', 15048525, 'c05b0e62023fed981399113a027abd5d09a313ffb7a907650ad169ab00e3fa45'],
      ['RolithaxLauncher-Windows-x64-Setup.exe', 68539221, 'bd7787391314a382a8d88c16c51336d85d0f7429d2b7adaf61e715cc8f976c3b'],
      ['RolithaxLauncher-Linux.tar.gz', 81774297, 'b40fd16699512c39e96dac370d83e6f62edf3271674608aa76c0f90a6056ea2a'],
      ...runtimes,
      ['SHA256SUMS.txt', 962, '21911edaa10c56b32cf377a106372b3bb87dd5c891c6f4255e980c764d68e3e3'],
    ],
  },
}

// Beta 快照用于接口不可达时兜底；正式发布渠道以 live 数据为准。
const betaSnapshots = {
  cnb: {
    tag: 'v1.9.1-Beta',
    publishedAt: '2026-12-13T01:41:05Z',
    assets: [
      [APK.current, 14730722, '66737888ce79b9200096e25b6682c424f3ea209afdcf48a69ad5480d43bcfd04'],
      ...runtimes,
      ['SHA256SUMS.txt', 761, '372e3ca67e20c063bcd743566ca21114d0e550fdd73c06070df882d8d80c2125'],
    ],
  },
  github: {
    tag: 'v1.9.1-Beta',
    publishedAt: '2026-12-13T01:38:20Z',
    assets: [
      [APK.current, 14730722, '37bbc47ad281b2c81561a5938d7ca4e029fd4843992b6f7d83d03c01266e50fc'],
      [DESKTOP.windows, 68448769, '765705965a6926bf594d3b97dd32dc0cf4a7032af678362df80fd0b5d43ee52f'],
      [DESKTOP.linux, 81304416, '56d700687869e168c7040a09e79642edc18c400fde3219808d8dc0ab523e5710'],
      ...runtimes,
      ['SHA256SUMS.txt', 962, '13dcc5f28eb91f8d479fb2ed58030e27272816f74965eed62a20a19ce85ecbca'],
    ],
  },
}

export function releaseSnapshots(channel = 'stable') {
  const snapshots = channel === 'beta' ? betaSnapshots : stableSnapshots
  return Object.fromEntries(Object.entries(snapshots).map(([source, snapshot]) => [
    source,
    normalizeRelease({
      tag_name: snapshot.tag,
      published_at: snapshot.publishedAt,
      assets: snapshot.assets.map(([name, size, digest]) => ({ name, size, digest })),
    }, source),
  ]))
}

function versionOrder(tag) {
  const [version, channel] = tag.slice(1).split('-')
  const parts = version.split('.').map(Number)
  while (parts.length < 4) parts.push(0)
  return [...parts, channel === 'Beta' ? 0 : channel === 'Force' ? 2 : 1]
}

export function compareVersions(first, second) {
  const secondOrder = versionOrder(second)
  return versionOrder(first).map((number, index) => number - secondOrder[index]).find(Boolean) || 0
}

/** 选择要展示的来源；任一渠道缺少数据时使用另一渠道，避免空白下载页。 */
export function preferredSource(releases, fastest) {
  const cnb = releases?.cnb?.tag
  const github = releases?.github?.tag
  if (!cnb) return 'github'
  if (!github) return 'cnb'
  if (cnb === github && Object.hasOwn(PROVIDERS, fastest)) return fastest
  return compareVersions(cnb, github) > 0 ? 'cnb' : 'github'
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

async function fetchJson(url, signal, timeoutMs = 4000, priority = 'auto') {
  const request = withTimeout(signal, timeoutMs)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      priority,
      cache: 'no-store',
      signal: request.signal,
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Public release metadata unavailable')
    }
    return await response.json()
  } finally {
    request.dispose()
  }
}

async function requestRelease(url, source, signal, priority) {
  const isBeta = new URL(url).searchParams.get('channel') === 'beta'
  const timeout = url instanceof URL ? (isBeta ? 9500 : 7500) : 4000
  const payload = await fetchJson(url.toString(), signal, timeout, priority)
  if (isBeta !== !!payload.prerelease || isBeta !== /-Beta$/.test(payload.tag_name)) {
    throw new Error('Unexpected release channel')
  }
  return normalizeRelease(payload, source)
}

export function pickBetaRelease(list) {
  if (!Array.isArray(list)) throw new Error('Invalid release list')
  const candidates = list.filter((item) => item && !item.draft && item.prerelease === true &&
    typeof item.tag_name === 'string' && TAG.test(item.tag_name) && item.tag_name.endsWith('-Beta'))
  if (!candidates.length) throw new Error('No beta release')
  candidates.sort((first, second) => compareVersions(second.tag_name, first.tag_name))
  return candidates[0]
}

async function requestBetaRelease(signal) {
  const list = await fetchJson(GITHUB_RELEASES, signal, 5000)
  return normalizeRelease(pickBetaRelease(list), 'github')
}

function siteEndpoint(source, pageUrl, channel, refresh) {
  const endpoint = new URL('/api/releases/' + source, pageUrl)
  if (channel === 'beta') endpoint.searchParams.set('channel', 'beta')
  if (refresh) endpoint.searchParams.set('refresh', '1')
  return endpoint
}

export async function fetchRelease(source, signal, pageUrl = window.location.href, channel = 'stable', refresh = false) {
  const beta = channel === 'beta'
  const endpoint = siteEndpoint(source, pageUrl, channel, refresh)
  if (source === 'github' && !beta) {
    try {
      return await requestRelease(PROVIDERS.github.latest, source, signal)
    } catch (error) {
      if (signal.aborted) throw error
      return requestRelease(endpoint, source, signal)
    }
  }
  try {
    return await requestRelease(endpoint, source, signal)
  } catch (error) {
    if (signal.aborted) throw error
    if (source === 'github') return requestBetaRelease(signal)
    if (beta) throw error
    return requestRelease(PROVIDERS.cnb.latest, source, signal)
  }
}

export function channelSnapshots() {
  return { stable: releaseSnapshots(), beta: releaseSnapshots('beta') }
}

export function latestRelease(records) {
  return records[preferredSource(records)]
}

export function isNewerBeta(tag, stableTag) {
  return !!tag && !!stableTag && tag.endsWith('-Beta') && compareVersions(tag, stableTag) > 0
}

export function betaAvailable({ stable, beta }) {
  return isNewerBeta(latestRelease(beta)?.tag, latestRelease(stable)?.tag)
}

export async function syncChannels(current, signal, {
  pageUrl = window.location.href, siteOnly = false, refresh = false, onUpdate,
} = {}) {
  const next = { ...current }
  let stablePending = Object.keys(PROVIDERS).length
  await Promise.all(Object.keys(CHANNELS).flatMap(channel =>
    Object.keys(PROVIDERS).map(async source => {
      const previous = current[channel][source]
      const request = siteOnly
        ? requestRelease(siteEndpoint(source, pageUrl, channel, refresh), source, signal, 'low')
        : fetchRelease(source, signal, pageUrl, channel, refresh)
      const release = await request.catch(() => null)
      if (signal.aborted) return
      const record = release && compareVersions(release.tag, previous.tag) >= 0
        ? { ...release, live: true }
        : { ...previous, live: false }
      next[channel] = { ...next[channel], [source]: record }
      if (channel === 'stable') stablePending--
      if (channel === 'stable' || !stablePending) {
        onUpdate?.({ stable: next.stable, beta: stablePending ? current.beta : next.beta })
      }
    }),
  ))
  return next
}

export function formatSize(bytes) {
  if (!bytes) return '大小待发布'
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(bytes / 1024 ** 2) + ' MB'
}
