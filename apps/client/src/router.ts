import { createRouter, createWebHistory, type RouteLocationNormalizedGeneric, type RouteRecordRaw } from 'vue-router'
import HomePage from './pages/HomePage.vue'
import NotFoundPage from './pages/NotFoundPage.vue'
import RecapPage from './pages/RecapPage.vue'
import RoomPage from './pages/RoomPage.vue'
import ScreenPage from './pages/ScreenPage.vue'

const upperCaseCode = ({ params }: RouteLocationNormalizedGeneric) => ({ code: String(params.code).toUpperCase() })

const routes: RouteRecordRaw[] = [
  { path: '/', component: HomePage },
  { path: '/room/:code', component: RoomPage, props: upperCaseCode },
  { path: '/screen/:code', component: ScreenPage, props: upperCaseCode },
  {
    path: '/game/:id',
    component: RecapPage,
    props: true,
    meta: { title: 'Questions and answers' },
  },
  { path: '/:rest(.*)', component: NotFoundPage },
]

if (import.meta.env.DEV) {
  routes.unshift(
    { path: '/dev', component: () => import('./dev/GalleryPage.vue') },
    { path: '/dev/:scene', component: () => import('./dev/ScenePage.vue'), props: true },
  )
}

export const router = createRouter({ history: createWebHistory(), routes })

router.afterEach(({ params, meta }) => {
  const page = meta.title ?? (typeof params.code === 'string' ? params.code.toUpperCase() : undefined)
  document.title = page ? `${page} | Mapguessr` : 'Mapguessr'
})
