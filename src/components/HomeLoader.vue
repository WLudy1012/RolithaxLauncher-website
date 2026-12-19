<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps({ ready: Boolean })
const visible = ref(true)
let listeners

function dismiss() {
  visible.value = false
  listeners?.abort()
}

onMounted(() => {
  if (location.hash || !matchMedia('(scripting: enabled) and (prefers-reduced-motion: no-preference)').matches) {
    dismiss()
    return
  }
  listeners = new AbortController()
  for (const event of ['keydown', 'pointerdown', 'scroll']) {
    window.addEventListener(event, dismiss, { passive: true, signal: listeners.signal })
  }
})
onBeforeUnmount(() => listeners?.abort())
</script>

<template>
  <div v-if="visible" class="home-loader" :class="{ ready }" aria-hidden="true" @animationend.self="dismiss">
    <svg width="256" height="154" viewBox="0 0 256 154" fill="none">
      <defs>
        <g id="turf">
          <path fill="#acdf68" d="m0 0 22-11L44 0 22 11Z"/>
          <path fill="#ad774c" d="m0 0 22 11v22L0 22Z"/>
          <path fill="#795539" d="M44 0 22 11v22l22-11Z"/>
          <path fill="#78b642" d="m0 0 22 11v7l-5-2.5v4L9 15.5v-4L0 7Z"/>
          <path fill="#498c42" d="M44 0 22 11v7l10-5v3l6-3v-3l6-3Z"/>
          <path fill="#805535" d="m3 14 5 2.5v5L3 19Z"/>
          <path fill="#996439" d="m32 21 5-2.5v4L32 25Z"/>
        </g>
      </defs>
      <g fill="var(--cloud)">
        <path d="M8 56h11V44h14V32h28v12h12v12h9v8H8Z"/>
        <path d="M180 80h15V68h23v8h13v8h15v6h-66Z"/>
      </g>
      <g fill="var(--accent)">
        <path d="M180 24h4v4h4v4h-4v4h-4v-4h-4v-4h4Z"/>
        <path opacity=".55" d="M70 95h6v6h-6zM88 23h4v4h-4zM185 112h4v4h-4z"/>
      </g>
      <use href="#turf" x="106" y="82"/>
      <use href="#turf" x="84" y="93"/>
      <use href="#turf" x="128" y="93"/>
      <use href="#turf" x="106" y="104"/>
      <path class="loader-shadow" d="m103 93 25-12.5L153 93l-25 12.5Z" fill="#305b39"/>
      <g class="loader-cube">
        <path fill="#fbfdda" d="m99 37 29-14.5L157 37l-29 14.5Z"/>
        <path fill="#dce69d" d="m99 37 29 14.5v30L99 67Z"/>
        <path fill="#a6b76a" d="m157 37-29 14.5v30L157 67Z"/>
        <path fill="#eef4b8" d="m107 37 12-6 10 5-12 6Zm23 6 8-4 6 3-8 4Z"/>
        <path fill="#c4d17c" d="m145 50 8-4v9l-8 4Zm-13 16 6-3v6l-6 3Z"/>
        <path fill="#303b2a" d="m103 50 5 2.5v6L103 56Zm16 8 5 2.5v6L119 64Zm-8 6 5 2.5v3L111 67Z"/>
      </g>
    </svg>
    <strong>Rolithax Launcher</strong>
    <span class="loader-track"></span>
  </div>
</template>

<style>
.home-loader { display: none }
@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
  :root:not(:has(:target)) .home-loader {
    position: fixed;
    inset: 0;
    z-index: 12;
    display: grid;
    place-content: center;
    justify-items: center;
    pointer-events: none;
    background: linear-gradient(165deg, var(--sky) -35%, var(--horizon) 72%);
    animation: loader-timeout .24s 2.2s forwards;
  }
  :root:not(:has(:target)) .home-loader.ready {
    animation: loader-timeout .24s 2.2s forwards, loader-exit .46s ease-in forwards;
  }
  .home-loader strong { font-size: 1.4rem; letter-spacing: -.045em }
  .loader-cube { animation: cube-bob 1.35s ease-in-out infinite }
  .loader-shadow { transform-origin: 128px 93px; animation: cube-shade 1.35s ease-in-out infinite }
  .loader-track {
    width: 132px;
    height: 4px;
    margin: 18px 0 38px;
    overflow: hidden;
    border-radius: 2px;
    background: color-mix(in srgb, var(--accent) 13%, transparent);
  }
  .loader-track::before {
    content: '';
    display: block;
    width: 40%;
    height: 100%;
    background: var(--accent);
    animation: loader-sweep 1.1s ease-in-out infinite alternate;
  }
}
@keyframes cube-bob { 0%, 100% { transform: translateY(4px) } 50% { transform: translateY(-9px) } }
@keyframes cube-shade { 0%, 100% { opacity: .42 } 50% { opacity: .18; transform: scale(.72) } }
@keyframes loader-sweep { to { transform: translateX(150%) } }
@keyframes loader-timeout { to { visibility: hidden; opacity: 0 } }
@keyframes loader-exit { from { opacity: 1 } to { opacity: 0 } }
</style>
