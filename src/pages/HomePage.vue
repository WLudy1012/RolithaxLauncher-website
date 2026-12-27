<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { assets, repository, plugin, sdk, catalog } from '../links'
import { betaAvailable, channelSnapshots, latestRelease, syncChannels } from '../lib/releases'
import HomeLoader from '../components/HomeLoader.vue'
import IconMark from '../components/IconMark.vue'
import ServerPreview from '../components/ServerPreview.vue'

const island = ref(null)
const islandSources = [440, 680, 960, 1362].map(w => `${assets}island-${w}.avif ${w}w`).join(', ')
const heroReady = ref(false)
const releases = shallowRef(channelSnapshots())
const stable = computed(() => latestRelease(releases.value.stable))
const showBeta = computed(() => betaAvailable(releases.value))

const request = new AbortController()
let idle
async function checkReleases() {
  const { signal } = request
  await syncChannels(releases.value, signal, {
    siteOnly: true,
    onUpdate: next => { releases.value = next },
  })
}

function scheduleCheck() {
  if (window.requestIdleCallback) {
    idle = window.requestIdleCallback(checkReleases, { timeout: 2500 })
  } else {
    checkReleases()
  }
}

onMounted(() => {
  heroReady.value = island.value.complete
  if (document.readyState === 'complete') scheduleCheck()
  else window.addEventListener('load', scheduleCheck, { once: true, signal: request.signal })
})
onBeforeUnmount(() => {
  request.abort()
  if (idle !== undefined) window.cancelIdleCallback(idle)
})

const platforms = [
  { id: 'android', name: 'Android', detail: 'Android 7.0+ · 本机开服与远端管理', format: 'APK' },
  { id: 'windows', name: 'Windows', detail: 'x64 · WinUI 3 远端管理客户端', format: 'EXE' },
  { id: 'linux', name: 'Linux', detail: 'x64 · MSLX 远端管理客户端', format: 'TAR.GZ' },
]
const providers = [
  { id: 'mslx', name: 'MSLX Daemon', text: '填写 Daemon 地址与 API Key，或粘贴 Rolithax 中心生成的配对原文。Android 也支持扫码配对。', link: plugin, action: '获取配对插件' },
  { id: 'mcsl', name: 'MCSL Future', text: '填写守护进程地址或 /api/v2 WebSocket 地址，使用远程访问 Token 连接。' },
  { id: 'mcsm', name: 'MCSManager 10', text: '填写 Web 面板地址和账户 API Key。指定节点 ID 可以只显示这个节点上的实例。' },
  { id: 'pterodactyl', name: 'Pterodactyl', text: '填写面板根地址和账户的 Client API Key。查看日志时，设备还需要能访问 Wings 的 WebSocket 地址。' },
]
const views = [
  { id: 'instances', name: '多实例管理', icon: 'layers', text: '把本机和不同节点的实例放在同一份列表里。按来源筛选，打开实例就能看日志、发送命令和重启服务端。' },
  { id: 'create', name: '手机本机开服', icon: 'plus', text: '选择游戏版本和服务端核心，分配内存。首次开服时再下载 Java 运行时，随时可以从资源中心安装模组。' },
]
const faqs = [
  ['可以用它启动 Minecraft 游戏吗？', 'Rolithax 用来运行和管理 Minecraft Java 服务器。加入世界时，请使用自己的游戏客户端。'],
  ['用手机开服需要准备什么？', '需要 Android 7.0 或更新版本。应用会按需下载 Java 运行时。可承载的人数取决于设备性能、服务端配置和网络。邀请外网玩家前，还需要配置可用的外部连接方式。'],
  ['远端管理支持哪些功能？', 'Android 和 Windows 可连接 MSLX Daemon、MCSL Future、MCSManager 10 和 Pterodactyl，查看状态、操作电源、读取日志和发送命令。MSLX 还支持管理文件、安装资源和使用 Schema。实际操作范围由账号权限决定。'],
  ['连接 MSLX 一定要装插件吗？', '用 Daemon 地址和 API Key 就能连接。要扫码、粘贴配对原文或调用扩展功能时，再在 Daemon 安装 Rolithax 插件。'],
  ['桌面端和鸿蒙能本机开服吗？', '本机开服目前仅支持 Android。Windows 和 Linux 提供远端管理安装包，HarmonyOS NEXT 仍在适配与验证中。'],
  ['Rolithax 开源吗？', '是的，Rolithax Launcher 采用 AGPL-3.0 许可证。你可以在 GitHub 查看源代码、提交问题，也可以加入下方 QQ 群参与开发和测试。'],
]
const provider = ref(null)
const selected = ref(views[0])
</script>

<template>
  <HomeLoader :ready="heroReady" />
  <section id="top" class="hero" aria-labelledby="home-title">
    <div class="sky" aria-hidden="true">
      <i v-for="n in 5" :key="n"></i>
    </div>
    <div class="container hero-inner">
      <div class="hero-copy">
        <a class="release-link" :href="stable.releaseUrl" target="_blank" rel="noopener noreferrer">
          <span class="signal-dot"></span> {{ stable.tag }} 稳定版已发布 <IconMark name="chevron" :size="14" />
        </a>
        <h1 id="home-title">随时管理你的<br /><em>Minecraft</em> 服务器</h1>
        <p>用 Android 开服，用手机或电脑远程管理。<br class="desktop-break" />查看实时日志，修改配置，安装模组。</p>
        <div class="hero-actions">
          <a class="button button--primary" href="/download">
            <IconMark name="download" :size="21" /> 下载 Rolithax
          </a>
          <a class="button button--quiet" :href="repository + '#快速开始'" target="_blank" rel="noopener noreferrer">
            <IconMark name="book" /> 快速上手
          </a>
        </div>
        <nav aria-label="按平台下载" class="hero-platforms">
          <a v-for="item in platforms" :key="item.id" :href="'/download#' + item.id">
            <IconMark :name="item.id" :size="18" /> {{ item.name }}
          </a>
        </nav>
      </div>
      <picture class="showcase">
        <source type="image/avif" :srcset="islandSources"
          sizes="(max-width: 760px) min(94vw, 410px), min(49vw, 646px)" />
        <img ref="island" class="island" @load="heroReady = true" @error="heroReady = true"
          :src="assets + 'island.webp'" width="1362" height="1155"
          :srcset="assets + 'island-small.webp 720w, ' + assets + 'island.webp 1362w'"
          sizes="(max-width: 760px) min(94vw, 410px), min(49vw, 646px)"
          fetchpriority="high" alt="草地方块浮岛上的小屋、服务器机架和瀑布" />
      </picture>
    </div>
  </section>

  <section id="console" class="container connections" aria-labelledby="connections-title">
    <div class="provider-bar">
      <h2 id="connections-title">支持连接</h2>
      <div class="providers">
        <button v-for="item in providers" :key="item.id" type="button"
          :aria-expanded="provider?.id === item.id" aria-controls="connect-guide"
          @click="provider = provider?.id === item.id ? null : item">
          <img :src="assets + item.id + '-56.webp'"
            :srcset="assets + item.id + '-56.webp 56w, ' + assets + item.id + '-96.webp 96w'"
            sizes="(max-width: 760px) 28px, 40px" width="40" height="40" alt="" decoding="async" />
          <span>{{ item.name }}</span>
          <IconMark name="chevron" :size="14" />
        </button>
      </div>
    </div>
    <div id="connect-guide" :hidden="!provider">
      <div v-if="provider" class="connect-info">
        <div>
          <strong>{{ provider.name }} · Android / Windows{{ provider.id === 'mslx' ? ' / Linux' : '' }}</strong>
          <p>{{ provider.text }}</p>
        </div>
        <a class="text-link" :href="provider.link || repository + '/blob/main/develop/agent/remote-panels.md'" target="_blank" rel="noopener noreferrer">
          {{ provider.action || '查看连接指南' }} <IconMark name="external" :size="17" />
        </a>
      </div>
    </div>
  </section>

  <section id="world" class="container split section">
    <div id="local" class="feature-copy">
      <p class="eyebrow">Android 客户端</p>
      <h2>从创建到维护，<br />一部手机就能搞定。</h2>
      <div class="view-switch" role="group" aria-label="查看应用界面">
        <button v-for="item in views" :key="item.id" type="button"
          :aria-pressed="selected.id === item.id" @click="selected = item">
          <IconMark :name="item.icon" :size="21" />
          <span><strong>{{ item.name }}</strong><span>{{ item.text }}</span></span>
        </button>
      </div>
      <a class="text-link" href="/download#android">下载 Android 版 <IconMark name="arrow" /></a>
    </div>
    <figure class="phone-stage">
      <div class="phone-frame">
        <Transition name="phone-swap">
          <img :key="selected.id" :src="assets + 'android-' + selected.id + '-414.webp'"
            :srcset="assets + 'android-' + selected.id + '-414.webp 414w, ' + assets + 'android-' + selected.id + '-720.webp 720w'"
            sizes="230px" decoding="async"
            :alt="'Rolithax Android 开发版的' + selected.name + '页面'"
            width="1080" height="2400" loading="lazy" />
        </Transition>
      </div>
      <figcaption>Android 开发版实机界面</figcaption>
    </figure>
  </section>

  <section id="schema" class="schema-section">
    <div class="container split section">
      <div class="feature-copy">
        <p class="eyebrow">Rolithax Schema</p>
        <h2>把实时日志<br />变成操作面板。</h2>
        <p>用 Chunky 预生成世界时，不用翻日志找进度。Schema 会从日志里读出区块数和剩余时间，授权后就能在面板上暂停或继续任务。</p>
        <p>Android 和 Windows 支持从 Git 仓库或 ZIP 安装面板。每个实例都可以单独授权命令和文件操作。</p>
        <div class="schema-links">
          <a class="text-link" :href="catalog" target="_blank" rel="noopener noreferrer">官方插件源 <IconMark name="external" :size="17" /></a>
          <a class="text-link" :href="sdk" target="_blank" rel="noopener noreferrer">开发 SDK <IconMark name="external" :size="17" /></a>
        </div>
      </div>
      <ServerPreview />
    </div>
  </section>

  <section id="platforms" class="container split section">
    <div class="feature-copy">
      <p class="eyebrow">下载中心</p>
      <h2>选择你的平台</h2>
      <p>手机上开服，电脑上管理远端。<br />按设备选择安装包，下载前可查看版本和校验值。</p>
      <a v-if="showBeta" class="text-link" href="/download?channel=beta">查看 Beta 版 <IconMark name="arrow" /></a>
      <a v-else class="text-link" href="/download">下载稳定版 <IconMark name="arrow" /></a>
    </div>
    <div class="platform-list">
      <a v-for="item in platforms" :key="item.id" :href="'/download#' + item.id">
        <IconMark :name="item.id" :size="30" />
        <span><strong>{{ item.name }}</strong><small>{{ item.detail }}</small></span>
        <span class="format">{{ item.format }}</span><IconMark name="download" />
      </a>
      <p>HarmonyOS NEXT 正在适配。<a class="text-link" :href="repository + '/blob/main/harmony/README.md'" target="_blank" rel="noopener noreferrer">查看进度 <IconMark name="external" :size="15" /></a></p>
    </div>
  </section>

  <section id="faq" class="container split section faq-section">
    <div class="feature-copy">
      <p class="eyebrow">常见问题</p>
      <h2>你可能想问</h2>
      <a class="text-link" :href="repository + '/issues'" target="_blank" rel="noopener noreferrer">在 GitHub 反馈问题 <IconMark name="external" :size="17" /></a>
    </div>
    <div class="faq-list">
      <details v-for="[question, answer] in faqs" :key="question">
        <summary>{{ question }}<IconMark name="plus" /></summary>
        <p>{{ answer }}</p>
      </details>
    </div>
  </section>
</template>
