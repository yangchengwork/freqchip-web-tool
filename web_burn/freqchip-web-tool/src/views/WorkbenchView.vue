<template>
  <div class="workbench">
    <nav class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </nav>

    <div class="tab-content">
      <FirmwareLibrary v-if="activeTab === 'firmware'" />
      <HistoryView v-else-if="activeTab === 'history'" />
      <ResourcePackages v-else-if="activeTab === 'resources'" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FirmwareLibrary from '../components/FirmwareLibrary.vue'
import HistoryView from '../components/HistoryView.vue'
import ResourcePackages from '../components/ResourcePackages.vue'

const tabs = [
  { id: 'firmware', label: '固件库' },
  { id: 'history', label: '历史记录' },
  { id: 'resources', label: '资源包' },
]

// 允许用 ?tab=resources 这类链接直接打开某个标签页（烧录页的"去导入资源包"会用到）
const route = useRoute()
const tabIds = tabs.map(tab => tab.id)
const activeTab = ref(tabIds.includes(route.query.tab as string) ? (route.query.tab as string) : 'firmware')

watch(() => route.query.tab, (tab) => {
  if (typeof tab === 'string' && tabIds.includes(tab)) {
    activeTab.value = tab
  }
})
</script>

<style scoped>
.workbench {
  max-width: 1200px;
  margin: 0 auto;
}

.tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid #e0e0e0;
  margin-bottom: 24px;
}

.tabs button {
  padding: 8px 16px;
  border: none;
  background: none;
  cursor: pointer;
  font-size: 14px;
  color: #666;
  border-bottom: 2px solid transparent;
  transition: all 0.2s;
}

.tabs button:hover {
  color: #333;
}

.tabs button.active {
  color: #1976d2;
  border-bottom-color: #1976d2;
}

.tab-content {
  min-height: 400px;
}
</style>
