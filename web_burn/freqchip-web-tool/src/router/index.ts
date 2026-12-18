import { createRouter, createWebHistory } from 'vue-router'
import WorkbenchView from '../views/WorkbenchView.vue'
import BurnView from '../views/BurnView.vue'
import BleOtaView from '../views/BleOtaView.vue'
import SettingsView from '../views/SettingsView.vue'
import PlatformSupport from '../components/PlatformSupport.vue'

export const router = createRouter({
  history: createWebHistory('/freqchip-web-tool/'),
  routes: [
    { path: '/', name: 'workbench', component: WorkbenchView },
    { path: '/burn', name: 'burn', component: BurnView },
    { path: '/ble-ota', name: 'ble-ota', component: BleOtaView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/platform', name: 'platform', component: PlatformSupport },
  ],
})
