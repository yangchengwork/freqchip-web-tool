<template>
  <div id="app">
    <header class="app-header">
      <h1>FreqChip Web Tool</h1>
      <nav class="nav-links">
        <router-link to="/">工作台</router-link>
        <router-link to="/burn">串口烧录</router-link>
        <router-link to="/ble-ota">BLE OTA</router-link>
        <router-link to="/settings">设置</router-link>
        <router-link to="/platform">平台支持</router-link>
      </nav>
      <StatusBadge />
    </header>
    <main>
      <router-view />
    </main>
    <PwaRefreshPrompt />
  </div>
</template>

<script setup lang="ts">
import StatusBadge from './components/StatusBadge.vue'
import PwaRefreshPrompt from './components/PwaRefreshPrompt.vue'
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: system-ui, -apple-system, sans-serif; }
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  border-bottom: 1px solid #e0e0e0;
}
.app-header h1 { font-size: 18px; }
.nav-links {
  display: flex;
  gap: 16px;
}
.nav-links a {
  color: #666;
  text-decoration: none;
  padding: 4px 8px;
  border-radius: 4px;
}
.nav-links a:hover {
  background: #f0f0f0;
  color: #333;
}
.nav-links a.router-link-active {
  color: #1976d2;
  font-weight: 500;
}
main { padding: 24px; }
</style>
