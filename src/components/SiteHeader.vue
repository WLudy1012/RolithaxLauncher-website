<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { assets, repository } from '../links'
import CommunityGroup from './CommunityGroup.vue'
import IconMark from './IconMark.vue'

defineProps({ page: { type: String, required: true } })
const menu = ref('')
const header = ref(null)
const navButton = ref(null)
const groupButton = ref(null)
const dark = ref(false)

function syncThemeColor(theme) {
  const color = theme === 'dark' ? '#0d1522' : '#f5fbff'
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', color)
    meta.removeAttribute('media')
  }
}

function toggleTheme() {
  dark.value = !dark.value
  const theme = dark.value ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  syncThemeColor(theme)
  try {
    localStorage.setItem('rolithax-theme', theme)
  } catch {}
}
function dismiss(event) {
  if (!header.value?.contains(event.target)) menu.value = ''
}
function closeMenu() {
  if (menu.value === 'group') groupButton.value.focus()
  if (menu.value === 'nav') navButton.value.focus()
  menu.value = ''
}
onMounted(() => {
  dark.value = document.documentElement.dataset.theme === 'dark'
  syncThemeColor(dark.value ? 'dark' : 'light')
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <header ref="header" class="site-header" @keydown.esc="closeMenu">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="Rolithax Launcher 首页">
        <img :src="assets + 'rolithax-logo-56.webp'" :srcset="assets + 'rolithax-logo-96.webp 2x'" width="38" height="38" alt="" />
        <span>Rolithax<span class="brand-suffix"> Launcher</span></span>
      </a>
      <button ref="navButton" class="icon-button menu-toggle" type="button"
        :aria-expanded="menu === 'nav'" aria-controls="site-navigation"
        aria-label="展开或收起导航" @click="menu = menu === 'nav' ? '' : 'nav'">
        <IconMark :name="menu === 'nav' ? 'close' : 'menu'" :size="22" />
      </button>
      <nav id="site-navigation" class="site-nav" :class="{ 'is-open': menu === 'nav' }"
        aria-label="主导航" @click="menu = ''">
        <a href="/#world">功能介绍</a>
        <a href="/#schema">Schema</a>
        <a href="/download" :aria-current="page === 'download' ? 'page' : null">下载中心</a>
        <a href="/#faq">常见问题</a>
        <a class="mobile-github" :href="repository" target="_blank" rel="noopener noreferrer">GitHub <IconMark name="external" :size="16" /></a>
      </nav>
      <div class="header-actions">
        <a class="icon-button github" :href="repository" target="_blank" rel="noopener noreferrer" aria-label="GitHub 源码">
          <IconMark name="github" :size="22" />
        </a>
        <button class="icon-button theme-toggle" type="button" @click="menu = ''; toggleTheme()" aria-label="切换明暗主题" :aria-pressed="dark">
          <IconMark :name="dark ? 'sun' : 'moon'" :size="21" />
        </button>
        <button ref="groupButton" type="button" class="group-toggle" :aria-controls="menu === 'group' ? 'qq-contact' : null"
          :aria-expanded="menu === 'group'" @click="menu = menu === 'group' ? '' : 'group'">
          <IconMark name="chat" :size="19" /> QQ 群
        </button>
        <div id="qq-contact" v-if="menu === 'group'" class="group-popup">
          <CommunityGroup />
        </div>
      </div>
    </div>
  </header>
</template>
