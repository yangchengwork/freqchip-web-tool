import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'

const routes: Array<RouteRecordRaw> = [
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/Home.vue')
  },
  {
    path: '/serial-burn',
    name: 'SerialBurn',
    // 开发环境下使用微应用，生产环境下使用占位符组件
    component: import.meta.env.DEV
      ? () => import('@/components/MicroAppContainer.vue')
      : () => import('@/views/SerialBurn.vue')
  },
  {
    path: '/bluetooth-upgrade',
    name: 'BluetoothUpgrade',
    component: import.meta.env.DEV
      ? () => import('@/components/MicroAppContainer.vue')
      : () => import('@/views/BluetoothUpgrade.vue')
  },
  {
    path: '/programmer-config',
    name: 'ProgrammerConfig',
    component: import.meta.env.DEV
      ? () => import('@/components/MicroAppContainer.vue')
      : () => import('@/views/ProgrammerConfig.vue')
  },
  {
    path: '/devburntools',
    name: 'DevBurnTools',
    component: () => import('@/components/DevBurnToolsContainer.vue')
  }
]

const router = createRouter({
  history: createWebHistory('/webserialburn'),
  routes
})

export default router