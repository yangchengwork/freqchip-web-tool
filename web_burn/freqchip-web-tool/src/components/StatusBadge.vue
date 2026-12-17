<template>
  <span class="status-badge" :class="status">
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSessionStore } from '../stores/session'

const store = useSessionStore()

const status = computed(() => store.connectionStatus)
const label = computed(() => {
  switch (store.connectionStatus) {
    case 'connected': return '已连接'
    case 'busy': return '操作中'
    default: return '未连接'
  }
})
</script>

<style scoped>
.status-badge {
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}
.disconnected { background: #f0f0f0; color: #666; }
.connected { background: #e8f5e9; color: #2e7d32; }
.busy { background: #fff3e0; color: #e65100; }
</style>
