import { createApp } from 'vue'
import '@/styles/base.css'
import '@/themes/index.ts'
import App from './App.vue'
import { router } from './router.ts'

createApp(App).use(router).mount('#app')
