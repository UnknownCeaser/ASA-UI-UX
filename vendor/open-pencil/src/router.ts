import { createRouter, createWebHistory } from 'vue-router'

import EditorView from './views/EditorView.vue'

const router = createRouter({
  // Track Vite's base so routes match when served under a subpath (ASA embeds
  // the PWA at /openpencil-app/). Defaults to '/' for a root-served build.
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', component: EditorView },
    { path: '/demo', component: EditorView, meta: { demo: true } },
    { path: '/share/:roomId', component: EditorView }
  ]
})

export default router
