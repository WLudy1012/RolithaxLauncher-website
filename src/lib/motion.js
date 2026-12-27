import { onMounted, onBeforeUnmount } from 'vue'

export function useSiteMotion() {
  let observer
  let preference
  const animations = new Set()

  function stop() {
    observer?.disconnect()
    for (const animation of animations) animation.cancel()
    animations.clear()
  }

  function configure() {
    stop()
    if (preference.matches || !Element.prototype.animate || !window.IntersectionObserver) return
    const belowFold = new WeakSet()
    observer = new IntersectionObserver((entries, current) => {
      for (const entry of entries) {
        if (!entry.isIntersecting && entry.boundingClientRect.top >= (entry.rootBounds?.bottom ?? innerHeight)) {
          belowFold.add(entry.target)
          continue
        }
        current.unobserve(entry.target)
        if (!entry.isIntersecting || !belowFold.has(entry.target)) continue
        if (entry.target.contains(document.activeElement)) continue
        const animation = entry.target.animate(
          [{ transform: 'translateY(14px)', opacity: .4 }, { transform: 'none', opacity: 1 }],
          { duration: 430, easing: 'cubic-bezier(.2,.75,.25,1)' },
        )
        animations.add(animation)
        animation.onfinish = animation.oncancel = () => animations.delete(animation)
      }
    })
    for (const item of document.querySelectorAll('.feature-copy, .phone-stage, .schema-demo, .platform-list, .runtime-section, .download-notes')) {
      observer.observe(item)
    }
  }

  function revealFocused() {
    for (const animation of animations) {
      if (animation.effect?.target?.contains(document.activeElement)) animation.cancel()
    }
  }

  onMounted(() => {
    preference = matchMedia('(prefers-reduced-motion: reduce)')
    configure()
    preference.addEventListener('change', configure)
    document.addEventListener('focusin', revealFocused)
  })
  onBeforeUnmount(() => {
    stop()
    preference?.removeEventListener('change', configure)
    document.removeEventListener('focusin', revealFocused)
  })
}
