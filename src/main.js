import { createApp, createSSRApp } from 'vue'
import './style.css'
import './home.css'
import App from './App.vue'

const root = document.querySelector('#app')
const create = root.children.length ? createSSRApp : createApp
create(App, { page: root.dataset.page }).mount(root)

if (location.hash) {
  try {
    const anchor = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (anchor) requestAnimationFrame(() => anchor.scrollIntoView())
  } catch {
    // An invalid fragment does not affect navigation.
  }
}
