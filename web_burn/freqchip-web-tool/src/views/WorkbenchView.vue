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
      <SettingsView v-else-if="activeTab === 'settings'" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import FirmwareLibrary from '../components/FirmwareLibrary.vue'
import HistoryView from '../components/HistoryView.vue'
import ResourcePackages from '../components/ResourcePackages.vue'
import SettingsView from '../components/SettingsView.vue'

const tabs = [
  { id: 'firmware', label: '固件库' },
  { id: 'history', label: '历史记录' },
  { id: 'resources', label: '资源包' },
  { id: 'settings', label: '设置' },
]

const activeTab = ref('firmware')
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
