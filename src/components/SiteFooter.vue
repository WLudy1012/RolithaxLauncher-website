<script setup>
import { assets, mirror, repository } from '../links'
import CommunityGroup from './CommunityGroup.vue'
import IconMark from './IconMark.vue'
</script>

<template>
  <footer class="site-footer">
    <section id="community" class="container community" aria-label="QQ 交流群">
      <span class="chat-mark"><IconMark name="chat" :size="30" /></span>
      <CommunityGroup />
    </section>
    <div class="container footer-inner">
      <div>
        <a class="brand" href="/">
          <img :src="assets + 'rolithax-logo-56.webp'" :srcset="assets + 'rolithax-logo-96.webp 2x'" width="30" height="30" alt="" />
          Rolithax Launcher
        </a>
        <p>独立开发的 MSLX Daemon 客户端，与 MSLTeam 无隶属关系。</p>
        <p><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">苏ICP备2026091149号</a></p>
      </div>
      <nav class="footer-links" aria-label="项目链接">
        <a :href="repository" target="_blank" rel="noopener noreferrer">GitHub <IconMark name="external" :size="14" /></a>
        <a :href="mirror" target="_blank" rel="noopener noreferrer">CNB 发布</a>
        <a :href="repository + '/issues'" target="_blank" rel="noopener noreferrer">问题反馈</a>
        <a :href="repository + '/blob/main/LICENSE'" target="_blank" rel="noopener noreferrer">AGPL-3.0</a>
        <a :href="repository + '/blob/main/DISCLAIMER.txt'" target="_blank" rel="noopener noreferrer">免责声明</a>
      </nav>
    </div>
  </footer>
</template>
