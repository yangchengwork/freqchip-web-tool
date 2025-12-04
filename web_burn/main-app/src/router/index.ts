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
    component: () => import('@/views/SerialBurn.vue')
  },
  {
    path: '/bluetooth-upgrade',
    name: 'BluetoothUpgrade',
    component: () => import('@/views/BluetoothUpgrade.vue')
  },
  {
    path: '/programmer-config',
    name: 'ProgrammerConfig',
    component: () => import('@/views/ProgrammerConfig.vue')
  },
  {
    path: '/devburntools',
    name: 'DevBurnTools',
    component: () => import('@/views/DevBurnTools.vue')
  }
]

const router = createRouter({
  history: createWebHistory('/webserialburn'),
  routes
})

export default router