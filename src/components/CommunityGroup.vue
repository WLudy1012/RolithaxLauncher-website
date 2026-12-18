<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { community } from '../links'
import IconMark from './IconMark.vue'

const number = ref(null)
const result = ref('')
let reset

async function copyNumber() {
  try {
    await navigator.clipboard.writeText(community.number)
    result.value = '已复制'
  } catch {
    if (!number.value) return
    const range = document.createRange()
    range.selectNodeContents(number.value)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    result.value = '请手动复制'
  }
  if (!number.value) return
  clearTimeout(reset)
  reset = setTimeout(() => result.value = '', 4000)
}
onBeforeUnmount(() => clearTimeout(reset))
</script>

<template>
  <div class="community-group">
    <div>
      <strong>{{ community.name }}</strong>
      <p>在 QQ 中搜索群号，交流开服经验，参与 Beta 测试。</p>
    </div>
    <div class="community-contact">
      <span ref="number" class="group-number">{{ community.number }}</span>
      <button type="button" class="button button--primary" @click="copyNumber">
        <IconMark :name="result === '已复制' ? 'check' : 'copy'" :size="17" />
        <span role="status">{{ result || '复制群号' }}</span>
      </button>
    </div>
  </div>
</template>
