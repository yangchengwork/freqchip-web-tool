<template>
  <div v-if="needRefresh" class="pwa-refresh-toast">
    <div class="toast-content">
      <span>新版本可用</span>
      <button @click="updateServiceWorker">更新</button>
      <button @click="closeToast">关闭</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'

const needRefresh = ref(false)
let updateSW: (() => Promise<void>) | null = null

onMounted(async () => {
  // @ts-ignore - registered by vite-plugin-pwa
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    try {
      const { registerSW } = await import('virtual:pwa-register')
      updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          needRefresh.value = true
        },
        onOfflineReady() {
          console.log('[PWA] 应用已可离线使用')
        },
      })
    } catch (err) {
      console.warn('[PWA] 注册失败:', err)
    }
  }
})

async function updateServiceWorker() {
  if (updateSW) {
    await updateSW()
  }
  needRefresh.value = false
}

function closeToast() {
  needRefresh.value = false
}
</script>

<style scoped>
.pwa-refresh-toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  animation: slideUp 0.3s ease-out;
}

.toast-content {
  background: #323232;
  color: white;
  padding: 12px 20px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.toast-content button {
  background: #1976d2;
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
}

.toast-content button:hover {
  background: #1565c0;
}

.toast-content button:last-child {
  background: transparent;
  color: #aaa;
}

.toast-content button:last-child:hover {
  color: white;
}

@keyframes slideUp {
  from {
    transform: translateX(-50%) translateY(100%);
    opacity: 0;
  }
  to {
    transform: translateX(-50%) translateY(0);
    opacity: 1;
  }
}
</style>
