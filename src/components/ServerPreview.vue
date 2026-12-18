<script setup>
import { ref } from 'vue'
import IconMark from './IconMark.vue'

const paused = ref(false)
const command = ref('chunky progress')

function toggleTask() {
  paused.value = !paused.value
  command.value = paused.value ? 'chunky pause world' : 'chunky continue world'
}
</script>

<template>
  <figure class="schema-demo">
    <div class="demo-heading">
      <span><IconMark name="layers" :size="23" /> Chunky 世界预生成</span>
      <span class="demo-state" :class="{ paused }" role="status">{{ paused ? '已暂停' : '正在预生成' }}</span>
    </div>
    <div class="demo-body">
      <p>已处理区块 <strong>25%</strong></p>
      <progress value="25" max="100" aria-label="已处理区块"></progress>
      <dl>
        <div><dt>世界</dt><dd>world</dd></div>
        <div><dt>已处理</dt><dd>1,024</dd></div>
        <div><dt>预计剩余</dt><dd>{{ paused ? '—' : '03:12' }}</dd></div>
      </dl>
      <button class="button button--quiet" type="button" @click="toggleTask">
        <IconMark :name="paused ? 'play' : 'pause'" :size="17" /> {{ paused ? '继续任务' : '暂停任务' }}
      </button>
    </div>
    <div class="demo-command"><IconMark name="terminal" /><code>{{ command }}</code></div>
    <figcaption>交互演示 · 使用示例日志，不连接真实服务器</figcaption>
  </figure>
</template>
