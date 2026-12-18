<script setup>
import { ref } from 'vue'

const props = defineProps({ asset: { type: Object, required: true } })
const feedback = ref('')
async function copyHash() {
  try {
    await navigator.clipboard.writeText(props.asset.hash)
    feedback.value = '已复制'
  } catch {
    feedback.value = '请选中上方摘要手动复制'
  }
}
</script>
<template>
  <details v-if="asset.hash" class="hash-details">
    <summary>查看 SHA-256</summary>
    <div class="hash-body">
      <code>{{ asset.hash }}</code>
      <button type="button" @click="copyHash">复制</button>
      <span role="status">{{ feedback }}</span>
    </div>
  </details>
  <p v-else class="hash-unavailable">此附件未公布 SHA-256</p>
</template>

<style scoped>
.hash-details, .hash-unavailable { margin-top: 7px; color: var(--muted); font-size: .82rem }
summary { width: fit-content; line-height: 2.3 }
summary:hover, button, [role=status] { color: var(--accent) }
.hash-body { padding: 10px 12px; background: var(--surface); border-radius: 10px }
code { display: block; color: var(--text); font-family: var(--mono); overflow-wrap: anywhere; user-select: all }
button { margin: 4px 8px 0 0; font-weight: 600; padding: 4px 0 }
</style>
