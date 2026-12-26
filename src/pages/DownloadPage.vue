<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  APK, CHANNELS, DESKTOP, DESKTOP_BUILDS, PROVIDERS,
  betaAvailable, channelSnapshots, formatSize, isNewerBeta, latestRelease, preferredSource, runtimeVersion, syncChannels,
} from '../lib/releases.js'
import IconMark from '../components/IconMark.vue'
import AssetHash from '../components/AssetHash.vue'
import { fastestSource, measureSources } from '../lib/latency.js'

const sources = Object.keys(PROVIDERS)
const channelKeys = Object.keys(CHANNELS)
const channel = ref('stable')
const records = shallowRef(channelSnapshots())
const showBeta = computed(() => betaAvailable(records.value))
const stableTag = computed(() => latestRelease(records.value.stable).tag)
const releases = computed(() => records.value[channel.value])
const syncing = ref(false)
const latencies = ref({})
const probing = ref(false)
const fastest = computed(() => fastestSource(latencies.value))
const hasLatency = computed(() => fastest.value !== null)
const chosen = ref('auto')
const sameVersion = computed(() => releases.value.cnb.tag === releases.value.github.tag)
const source = computed(() => preferredSource(releases.value, chosen.value === 'auto' ? fastest.value : chosen.value))
const release = computed(() => releases.value[source.value])
const provider = computed(() => PROVIDERS[source.value])
const updating = computed(() => probing.value || syncing.value)
const status = computed(() => syncing.value ? 'loading' : release.value.live ? 'live' : 'snapshot')
const isBeta = computed(() => channel.value === 'beta')

function latencyLabel(key) {
  if (probing.value && latencies.value[key] == null) return '测速中'
  return latencies.value[key] == null ? '未测得' : latencies.value[key] + ' ms'
}

const packages = computed(() => {
  const current = release.value
  const android = current.assets[APK.current]
    ? [{ id: 'android', name: 'Android', filename: APK.current, description: 'Android 7.0 及以上。支持远端管理，本机开服时按需下载 Java。' }]
    : [
      { id: 'android', name: 'Android 完整版', filename: APK.full, description: '此历史版本内置 Java 17 运行时。' },
      { id: 'android-lite', name: 'Android 精简版', filename: APK.lite, description: '此历史版本在手机本机开服时按需下载 Java 运行时。' },
    ].filter((item) => current.assets[item.filename])
  if (android[0]) android[0].id = 'android'
  const desktop = [
    { id: 'windows', name: 'Windows', format: 'EXE / x64', filename: DESKTOP.windows, description: '用 WinUI 3 客户端远端管理服务器。安装包内含运行时。' },
    { id: 'linux', name: 'Linux', format: 'TAR.GZ / x64', filename: DESKTOP.linux, description: '包含 Java 运行时。解压后启动客户端，连接远端 MSLX Daemon。' },
  ]
  return [...android, ...desktop].map((item) => {
    const fallback = sources.find((key) => {
      const record = releases.value[key]
      return record.assets[item.filename] && (!isBeta.value || isNewerBeta(record.tag, stableTag.value))
    })
    const origin = current.assets[item.filename] ? source.value : fallback || source.value
    const { tag, assets } = releases.value[origin]
    return { ...item, asset: assets[item.filename], tag, source: origin }
  })
})

const runtimeAssets = computed(() => Object.values(release.value.assets)
  .filter((asset) => runtimeVersion(asset.name))
  .sort((first, second) => runtimeVersion(first.name) - runtimeVersion(second.name)))
const checksumAsset = computed(() => release.value.assets['SHA256SUMS.txt'])
const dateLabel = computed(() => {
  const value = Date.parse(release.value.publishedAt)
  return Number.isFinite(value)
    ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(value)
    : '时间待发布'
})

const statusLabels = {
  loading: '同步中',
  live: '实时数据',
  snapshot: '发布快照',
}

let activeRequest
let probeRequest
let lastProbe
let probeTimer

const probeTags = computed(() => sources.map(key => {
  const record = releases.value[key]
  return record.assets['SHA256SUMS.txt'] ? record.tag : ''
}).join('|'))

function scheduleProbe(force = false) {
  if (!force && lastProbe === probeTags.value) return
  clearTimeout(probeTimer)
  probeRequest?.abort()
  lastProbe = probeTags.value
  latencies.value = {}
  probing.value = true
  probeTimer = setTimeout(probeSources, syncing.value ? 350 : 0)
}

async function probeSources() {
  probeRequest = new AbortController()
  const { signal } = probeRequest
  const { cnb, github } = releases.value
  try {
    const result = await measureSources({
      cnb: cnb.assets['SHA256SUMS.txt'] && cnb.tag,
      github: github.assets['SHA256SUMS.txt'] && github.tag,
    }, signal, (source, ms) => {
      latencies.value[source] = ms
    })
    if (!signal.aborted) latencies.value = result
  } finally {
    if (!signal.aborted) probing.value = false
  }
}

function selectChannel(value) {
  if (!channelKeys.includes(value) || (value === 'beta' && !showBeta.value)) return
  channel.value = value
  const url = new URL(window.location.href)
  if (value === 'stable') url.searchParams.delete('channel')
  else url.searchParams.set('channel', value)
  if (url.href !== window.location.href) {
    try {
      window.history.replaceState(window.history.state, '', url)
    } catch {}
  }
}

async function refreshReleases(manual = false) {
  activeRequest?.abort()
  activeRequest = new AbortController()
  const { signal } = activeRequest
  syncing.value = true
  scheduleProbe(manual)
  try {
    await syncChannels(records.value, signal, {
      refresh: manual,
      onUpdate(next) {
        records.value = next
        if (isBeta.value && !showBeta.value) channel.value = 'stable'
      },
    })
    if (signal.aborted) return
    const requested = new URLSearchParams(window.location.search).get('channel')
    if (requested === 'beta' || channel.value === 'beta') selectChannel(showBeta.value ? 'beta' : 'stable')
  } finally {
    if (!signal.aborted) syncing.value = false
  }
}

watch([channel, probeTags, sameVersion], () => {
  if (!sameVersion.value) chosen.value = 'auto'
  scheduleProbe()
})
onMounted(() => {
  if (new URLSearchParams(window.location.search).get('channel') === 'beta') selectChannel('beta')
  refreshReleases()
})
onBeforeUnmount(() => {
  clearTimeout(probeTimer)
  activeRequest?.abort()
  probeRequest?.abort()
})
</script>

<template>
  <div class="download-page">
    <section id="packages" aria-labelledby="download-heading">
      <div class="container">
        <div class="download-heading">
          <div>
            <p class="eyebrow">Rolithax Launcher</p>
            <h1 id="download-heading">下载客户端</h1>
          </div>
          <fieldset v-if="showBeta" class="package-filters">
            <legend class="sr-only">发布渠道</legend>
            <label v-for="key in channelKeys" :key="key">
              <input class="sr-only" type="radio" name="release-channel" :value="key"
                :checked="channel === key" @change="selectChannel(key)" />
              <span>{{ CHANNELS[key].label }}</span>
            </label>
          </fieldset>
        </div>
        <div class="release-overview" aria-live="polite">
          <strong><template v-if="!showBeta">稳定版 </template>{{ release.tag }}</strong>
          <span v-if="showBeta" class="static-channel">稳定版 · 启用 JavaScript 后可切换 Beta</span>
          <time :datetime="release.publishedAt || null">{{ dateLabel }}</time>
          <span>{{ provider.name }} · {{ statusLabels[status] }}</span>
          <a class="text-link" :href="release.releaseUrl">发布说明 <IconMark name="external" :size="16" /></a>
        </div>
        <p v-if="isBeta" class="beta-note" role="note">
          Beta 版用于测试，可能不稳定。安装前请核对发布日期，遇到问题可以到 <a class="text-link" href="#community">QQ 群反馈</a>。
        </p>
        <div class="package-grid">
          <article v-for="item in packages" :id="item.id" :key="item.filename" class="package-card">
            <div class="package-meta">
              <IconMark :name="item.id.split('-')[0]" :size="32" />
              <span>{{ item.format || 'APK' }}</span>
            </div>
            <h2>{{ item.name }}</h2>
            <p class="package-description">{{ item.description }}</p>
            <div class="package-source">
              <span>{{ PROVIDERS[item.source].name }} · {{ item.tag }}</span>
              <span v-if="item.asset?.size">{{ formatSize(item.asset.size) }}</span>
            </div>
            <a v-if="item.asset" class="button button--primary package-link" :href="item.asset.url">
              <IconMark name="download" /> 下载 {{ item.name }}
            </a>
            <a v-else class="button button--quiet package-link" :href="release.releaseUrl">
              查看 {{ item.name }} 发布附件 <IconMark name="external" :size="17" />
            </a>
            <p class="package-filename">{{ item.filename }}</p>
            <AssetHash v-if="item.asset" :key="item.asset.hash" :asset="item.asset" />
          </article>
        </div>
        <div class="source-note">
          <div class="source-details" role="group" aria-label="下载源">
            <button type="button" :aria-pressed="chosen === 'auto'" @click="chosen = 'auto'">自动选择</button>
            <button v-for="key in sources" :key="key" type="button" :disabled="!sameVersion"
              :aria-pressed="chosen === key" @click="chosen = key">
              {{ PROVIDERS[key].name }} <span>{{ latencyLabel(key) }}</span>
            </button>
          </div>
          <button type="button" class="refresh-button" :disabled="updating" @click="refreshReleases(true)">
            <IconMark name="refresh" :size="16" /> {{ updating ? '同步中…' : '重新同步' }}
          </button>
        </div>
        <p class="source-message" v-if="status === 'snapshot'">当前使用 {{ provider.name }} 的发布快照，可前往发布说明核对最新版本。</p>
        <p v-if="!sameVersion" class="source-message">两个来源版本不同，优先使用较新的版本。各平台的实际来源见下载按钮上方。</p>
        <p v-else class="source-message probe-note">
          <template v-if="!probing && !hasLatency">本机未测得响应时间，可手动选择下载源。</template>
          <template v-else>耗时由本机浏览器请求校验清单测得，仅供选源参考。</template>
          当前使用 {{ provider.name }}，缺少的附件会从另一来源补齐。
        </p>
      </div>
    </section>

    <section v-if="runtimeAssets.length || checksumAsset" class="runtime-section container" aria-labelledby="runtime-heading">
      <div class="runtime-head">
        <p class="eyebrow">Android · Java</p>
        <h2 id="runtime-heading">运行时与校验</h2>
        <p class="section-intro">Android 本机开服时会自动下载 Java。手动安装时，选好 Java 版本后请核对设备架构。</p>
      </div>
      <ul class="runtime-list">
        <li v-for="asset in runtimeAssets" :key="asset.name" class="runtime-row">
          <div>
            <strong>Java {{ runtimeVersion(asset.name) }}</strong>
            <span class="runtime-filename">{{ asset.name }}</span>
            <AssetHash v-if="asset.hash" :key="asset.hash" :asset="asset" />
          </div>
          <span class="runtime-size">{{ asset.size ? formatSize(asset.size) : '' }}</span>
          <a :href="asset.url" :aria-label="'下载 ' + asset.name">下载 <span aria-hidden="true">↓</span></a>
        </li>
        <li v-if="checksumAsset" class="runtime-row">
          <div>
            <strong>{{ provider.name }} 附件校验清单</strong>
            <span class="runtime-filename">{{ checksumAsset.name }}</span>
          </div>
          <span class="runtime-size"></span>
          <a :href="checksumAsset.url">下载 <span aria-hidden="true">↓</span></a>
        </li>
      </ul>
    </section>

    <section class="download-notes container" aria-labelledby="install-heading">
      <div class="notes-heading">
        <p class="eyebrow">安装与迁移</p>
        <h2 id="install-heading">安装前确认</h2>
      </div>
      <div class="notes-content">
        <p>不同来源的同名安装包可能有不同的 SHA-256，请使用对应安装包下方的校验值。</p>
        <p>Linux 解压后运行 <code>RolithaxLauncher/bin/RolithaxLauncher</code>。</p>
        <p>从早期 MSLX Android 迁移时，先在旧应用导出备份，再到 Rolithax Launcher 中导入。系统会把两者识别为独立应用。</p>
        <div class="release-links">
          <a :href="PROVIDERS.cnb.releases">CNB 发布列表 <span aria-hidden="true">↗</span></a>
          <a :href="PROVIDERS.github.releases">GitHub 发布列表 <span aria-hidden="true">↗</span></a>
          <a :href="DESKTOP_BUILDS">Windows / Linux 开发构建 <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.static-channel { display: none }
@media (scripting: none) {
  .static-channel { display: inline; grid-column: 1/-1 }
}
#packages {
  padding-block: clamp(36px, 5vw, 68px) 42px;
  background: linear-gradient(165deg, var(--horizon), var(--soft) 47%, var(--bg) 95%);
}
.download-heading, .release-overview, .package-meta, .package-source, .source-note, .source-details, .refresh-button {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 18px;
}
.download-heading, .source-note, .package-source, .package-meta { justify-content: space-between }
.download-heading { gap: 22px; align-items: end }
h1 { font-size: clamp(2.2rem, 4vw, 3.3rem); margin-top: 8px }
.package-filters {
  display: flex;
  border-radius: 13px;
  background: color-mix(in srgb, var(--line) 68%, transparent);
  margin: 0;
  padding: 5px;
  border: 0;
}
.package-filters span {
  display: block;
  text-align: center;
  padding: 8px 22px;
  min-width: 95px;
  color: var(--muted);
  font-size: .94rem;
  font-weight: 600;
  border-radius: 9px;
  cursor: pointer;
}
.package-filters input:focus-visible + span { outline: 3px solid var(--accent) }
.package-filters input:checked + span { color: var(--accent); background: var(--raised); box-shadow: 0 2px 8px #15366412 }
.release-overview, .beta-note, .source-note, .source-message, .package-source { font-size: .9rem; color: var(--muted) }
.release-overview { margin: 22px 0 30px; gap: 8px 18px }
.release-overview strong { font-size: 1.08rem; color: var(--text) }
.beta-note { margin: -10px 0 24px }
.package-grid { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 20px }
.package-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: clamp(20px, 2.2vw, 30px);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 20px;
  box-shadow: var(--shadow);
}
.package-card:target { border-color: var(--accent); box-shadow: 0 0 0 3px var(--soft) }
.package-meta { color: var(--accent) }
.package-meta span, .package-filename { font-family: var(--mono); font-size: .78rem; color: var(--muted) }
.package-card h2 { font-size: 1.85rem; margin-top: 20px }
.package-description { text-wrap: pretty; margin: 10px 0 22px; color: var(--muted); font-size: .96rem; line-height: 1.8 }
.package-source { margin: auto 0 12px; font-size: .83rem; gap: 6px }
.package-link { min-height: 46px; font-size: .95rem; padding: 10px 12px }
.package-filename { margin-top: 16px; overflow-wrap: anywhere }
.source-note { margin-top: 24px; font-size: .85rem }
.source-details {
  gap: 3px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--surface);
}
.source-details button {
  padding: 7px 13px;
  min-height: 36px;
  font-weight: 600;
  border-radius: 9px;
}
.source-details span { margin-left: 4px; font-weight: 400; font-variant-numeric: tabular-nums }
.source-details button:hover:enabled { color: var(--accent) }
.source-details button[aria-pressed="true"] { background: var(--raised); color: var(--accent); box-shadow: 0 2px 8px #15366412 }
.source-details button:disabled { cursor: default }
.refresh-button { gap: 6px; min-height: 36px }
.refresh-button:hover:not(:disabled) { color: var(--accent) }
.refresh-button:disabled { cursor: wait }
.source-message { margin-top: 10px }
.runtime-section, .download-notes {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: clamp(24px, 7vw, 80px);
  padding-block: clamp(44px, 6vw, 72px);
  border-top: 1px solid var(--line);
}
.runtime-head h2, .notes-heading h2 { font-size: clamp(1.75rem, 3vw, 2.5rem); margin-top: 12px }
.section-intro { margin-top: 16px; color: var(--muted); line-height: 1.8 }
.notes-content code { overflow-wrap: anywhere }
.runtime-list {
  min-width: 0;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--line);
  list-style: none;
}

.runtime-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: start;
  gap: 12px;
  padding-block: 15px;
  border-bottom: 1px solid var(--line);
}

.runtime-row strong {
  color: var(--text);
  font-size: 1rem;
  font-weight: 600;
}

.runtime-filename,
.runtime-size {
  color: var(--muted);
  font-family: var(--mono, ui-monospace, monospace);
  font-size: 0.76rem;
  overflow-wrap: anywhere;
}

.runtime-filename {
  display: block;
  margin-top: 5px;
}

.runtime-row .hash-details {
  margin-top: 4px;
}

.runtime-row > a {
  color: var(--accent);
  padding: 4px;
  font-size: 0.85rem;
  white-space: nowrap;
}

.notes-content {
  display: grid;
  align-content: start;
  gap: 14px;
  min-width: 0;
  color: var(--muted);
  line-height: 1.8;
}

.release-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  margin-top: 8px;
  color: var(--accent);
  font-size: 0.9rem;
}

@media (max-width: 920px) {
  .package-grid { gap: 12px }
  .package-card { padding: 18px }
  .package-source { font-size: .78rem }
}
@media (max-width: 800px) {
  .package-grid, .runtime-section, .download-notes { grid-template-columns: minmax(0,1fr) }
  .package-card { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 10px 14px; padding: 22px }
  .package-meta { display: contents }
  .package-meta span { grid-area: 1/2; justify-self: end }
  .package-card h2 { grid-area: 1/2; margin: 0; font-size: 1.45rem }
  .package-card > :is(p, .package-source, a, details) { grid-column: 1/-1; margin: 0 }
  .package-description { font-size: .925rem }
  .download-heading { gap: 15px }
  .release-overview { font-size: .83rem; gap: 6px 12px; margin: 18px 0 }
  .release-overview strong { font-size: .95rem }
  .beta-note { margin: 0 0 16px }
}
@media (max-width: 560px) {
  .release-overview { display: grid; grid-template-columns: auto 1fr; justify-items: start }
  .release-overview a, .release-overview time { justify-self: end }
  .source-details { width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); align-items: stretch }
  .source-details button { padding: 6px 3px }
  .source-details span { display: block; margin-left: 0; font-size: .77rem }
  .refresh-button { margin-left: auto }
  .package-filters { width: 100% }
  .package-filters label { flex: 1 }
  .package-card { padding: 18px }
  .runtime-row { grid-template-columns: minmax(0,1fr) auto }
  .runtime-size { display: none }
}
@media (max-width: 370px) {
  .package-meta span { grid-area: 2/1/3/-1; justify-self: start }
}
@media (scripting: none) {
  .source-note, .probe-note { display: none }
}
</style>
