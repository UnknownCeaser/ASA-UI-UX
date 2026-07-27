import { createHead } from '@unhead/vue/client'
import { createApp } from 'vue'

import './app.css'
import { IS_TAURI } from '@/constants'
import { preloadFonts } from '@/engine/fonts'

import App from './App.vue'
import router from './router'

preloadFonts()
const head = createHead()
createApp(App).use(router).use(head).mount('#app')

// Skip the service worker when embedded in ASA (`?embed`): the PWA is always
// served fresh + same-origin, and a caching SW would serve stale canvas assets
// after ASA rebuilds. Keep it for the standalone/desktop app.
const isEmbed = new URLSearchParams(window.location.search).has('embed')
if (!IS_TAURI && !isEmbed) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: true })
  })
}
