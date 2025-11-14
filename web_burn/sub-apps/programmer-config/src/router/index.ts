import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'

const routes: Array<RouteRecordRaw> = [
  {
    path: '/',
    name: 'ProgrammerConfigHome',
    component: () => import('@/views/ProgrammerConfigHome.vue')
  },
  {
    path: '/batch-burn',
    name: 'BatchBurn',
    component: () => import('@/views/BatchBurn.vue')
  },
  {
    path: '/config-management',
    name: 'ConfigManagement',
    component: () => import('@/views/ConfigManagement.vue')
  },
  {
    path: '/production-data',
    name: 'ProductionData',
    component: () => import('@/views/ProductionData.vue')
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router