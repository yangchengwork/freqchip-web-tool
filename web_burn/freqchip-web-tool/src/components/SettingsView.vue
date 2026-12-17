<template>
  <div class="settings-view">
    <h3>设置</h3>

    <div class="setting-group">
      <label>语言</label>
      <select v-model="settings.language" @change="saveSettings">
        <option value="zh-CN">简体中文</option>
        <option value="en-US">English</option>
      </select>
    </div>

    <div class="setting-group">
      <label>主题</label>
      <select v-model="settings.theme" @change="saveSettings">
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </div>

    <div class="setting-group">
      <label>
        <input type="checkbox" v-model="settings.autoReconnect" @change="saveSettings" />
        自动重连设备
      </label>
    </div>

    <div class="setting-group">
      <label>默认波特率</label>
      <select v-model="settings.defaultBaudRate" @change="saveSettings">
        <option :value="9600">9600</option>
        <option :value="115200">115200</option>
        <option :value="460800">460800</option>
        <option :value="921600">921600</option>
      </select>
    </div>

    <div class="setting-group">
      <label>数据管理</label>
      <button class="reset-btn" @click="handleReset">重置所有设置</button>
    </div>

    <div v-if="saved" class="saved-notice">设置已保存</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { settingsService } from '../services'
import type { AppSettings } from '../db/repositories'

const settings = ref<AppSettings>({
  language: 'zh-CN',
  theme: 'light',
  autoReconnect: false,
  defaultBaudRate: 115200,
})

const saved = ref(false)

async function loadSettings() {
  settings.value = await settingsService.getAll()
}

async function saveSettings() {
  await settingsService.setMany(settings.value)
  saved.value = true
  setTimeout(() => { saved.value = false }, 2000)
}

async function handleReset() {
  if (confirm('确定要重置所有设置吗？')) {
    await settingsService.reset()
    await loadSettings()
  }
}

onMounted(loadSettings)
</script>

<style scoped>
.settings-view {
  max-width: 500px;
}

.settings-view h3 {
  margin: 0 0 24px 0;
}

.setting-group {
  margin-bottom: 20px;
}

.setting-group label {
  display: block;
  margin-bottom: 8px;
  font-weight: 500;
  color: #333;
}

.setting-group select {
  padding: 8px 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  width: 200px;
}

.setting-group input[type="checkbox"] {
  margin-right: 8px;
}

.reset-btn {
  padding: 8px 16px;
  background: #f44336;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.reset-btn:hover {
  background: #d32f2f;
}

.saved-notice {
  position: fixed;
  bottom: 24px;
  right: 24px;
  background: #4caf50;
  color: white;
  padding: 12px 24px;
  border-radius: 4px;
  animation: fadeIn 0.3s;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
