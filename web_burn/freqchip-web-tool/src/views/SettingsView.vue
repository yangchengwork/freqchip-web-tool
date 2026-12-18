<template>
  <div class="settings-view">
    <h2>设置</h2>

    <div class="settings-section">
      <h3>应用设置</h3>
      
      <div class="setting-item">
        <label>语言</label>
        <select v-model="settings.language" @change="saveSettings">
          <option value="zh-CN">简体中文</option>
          <option value="en-US">English</option>
        </select>
      </div>

      <div class="setting-item">
        <label>主题</label>
        <select v-model="settings.theme" @change="saveSettings">
          <option value="light">浅色</option>
          <option value="dark">深色</option>
        </select>
      </div>

      <div class="setting-item">
        <label>
          <input type="checkbox" v-model="settings.autoReconnect" @change="saveSettings" />
          自动重连
        </label>
      </div>

      <div class="setting-item">
        <label>默认波特率</label>
        <select v-model="settings.defaultBaudRate" @change="saveSettings">
          <option :value="115200">115200</option>
          <option :value="460800">460800</option>
          <option :value="921600">921600</option>
          <option :value="1500000">1500000</option>
        </select>
      </div>
    </div>

    <div class="settings-section">
      <h3>数据管理</h3>
      
      <div class="setting-item">
        <div class="setting-info">
          <label>备份数据</label>
          <p class="setting-desc">导出所有设置、设备、操作记录、固件库到 ZIP 文件</p>
        </div>
        <button class="btn-primary" @click="handleBackup" :disabled="backupInProgress">
          {{ backupInProgress ? '备份中...' : '创建备份' }}
        </button>
      </div>

      <div class="setting-item">
        <div class="setting-info">
          <label>恢复数据</label>
          <p class="setting-desc">从 ZIP 备份文件恢复数据</p>
        </div>
        <div class="button-group">
          <label class="btn-secondary" :class="{ disabled: restoreInProgress }">
            {{ restoreInProgress ? '恢复中...' : '选择备份文件' }}
            <input type="file" accept=".zip" @change="handleRestore" style="display: none" />
          </label>
        </div>
      </div>

      <div class="setting-item">
        <div class="setting-info">
          <label>清除所有数据</label>
          <p class="setting-desc">删除所有本地数据，包括固件库、操作记录等</p>
        </div>
        <button class="btn-danger" @click="handleClearAll">清除数据</button>
      </div>
    </div>

    <div v-if="message" class="message" :class="messageType">
      {{ message }}
    </div>

    <!-- Restore confirmation dialog -->
    <div v-if="showRestoreDialog" class="dialog-overlay" @click="cancelRestore">
      <div class="dialog" @click.stop>
        <h3>恢复备份</h3>
        <div v-if="backupManifest" class="manifest-info">
          <p><strong>备份时间:</strong> {{ formatDate(backupManifest.createdAt) }}</p>
          <p><strong>应用版本:</strong> {{ backupManifest.appVersion }}</p>
          <p><strong>包含数据:</strong></p>
          <ul>
            <li>固件: {{ backupManifest.counts.firmwares }} 个</li>
            <li>设备: {{ backupManifest.counts.devices }} 个</li>
            <li>操作记录: {{ backupManifest.counts.operations }} 个</li>
            <li>设置: {{ backupManifest.counts.settings }} 项</li>
          </ul>
        </div>
        <div class="dialog-actions">
          <select v-model="conflictStrategy" class="conflict-select">
            <option value="skip">跳过已存在的数据</option>
            <option value="overwrite">覆盖已存在的数据</option>
          </select>
          <button class="btn-secondary" @click="cancelRestore">取消</button>
          <button class="btn-primary" @click="confirmRestore" :disabled="restoreInProgress">
            {{ restoreInProgress ? '恢复中...' : '确认恢复' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { settingsService, backupService, restoreService } from '../services';
import type { AppSettings } from '../db/repositories';
import type { BackupManifest } from '../services/backup';
import { db } from '../db';

const settings = ref<AppSettings>({
  language: 'zh-CN',
  theme: 'light',
  autoReconnect: false,
  defaultBaudRate: 115200,
});

const message = ref('');
const messageType = ref<'success' | 'error'>('success');
const backupInProgress = ref(false);
const restoreInProgress = ref(false);
const showRestoreDialog = ref(false);
const backupManifest = ref<BackupManifest | null>(null);
const conflictStrategy = ref<'skip' | 'overwrite'>('skip');
let pendingBackupFile: Blob | null = null;

onMounted(async () => {
  settings.value = await settingsService.getAll();
});

async function saveSettings() {
  await settingsService.setMany(settings.value);
  showMessage('设置已保存', 'success');
}

async function handleBackup() {
  backupInProgress.value = true;
  try {
    await backupService.downloadBackup({ includeFirmwareBinaries: true });
    showMessage('备份创建成功', 'success');
  } catch (err) {
    showMessage(`备份失败: ${err}`, 'error');
  } finally {
    backupInProgress.value = false;
  }
}

async function handleRestore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  restoreInProgress.value = true;
  try {
    // Validate backup first
    const validation = await restoreService.validateBackup(file);
    if (!validation.valid) {
      showMessage(`备份文件无效: ${validation.error}`, 'error');
      restoreInProgress.value = false;
      return;
    }

    // Show confirmation dialog
    backupManifest.value = validation.manifest!;
    pendingBackupFile = file;
    showRestoreDialog.value = true;
    restoreInProgress.value = false;
  } catch (err) {
    showMessage(`验证备份失败: ${err}`, 'error');
    restoreInProgress.value = false;
  }

  // Reset file input
  input.value = '';
}

async function confirmRestore() {
  if (!pendingBackupFile) return;

  restoreInProgress.value = true;
  try {
    const result = await restoreService.restoreFromZip(pendingBackupFile, {
      conflictStrategy: conflictStrategy.value,
    });

    showRestoreDialog.value = false;
    pendingBackupFile = null;

    if (result.success) {
      let msg = `恢复成功：固件 ${result.counts.firmwares} 个，设备 ${result.counts.devices} 个，操作记录 ${result.counts.operations} 个`;
      if (result.conflicts.firmwares > 0 || result.conflicts.devices > 0) {
        msg += `（跳过冲突：固件 ${result.conflicts.firmwares} 个，设备 ${result.conflicts.devices} 个）`;
      }
      showMessage(msg, 'success');
    } else {
      showMessage(`恢复失败: ${result.error}`, 'error');
    }
  } catch (err) {
    showMessage(`恢复失败: ${err}`, 'error');
  } finally {
    restoreInProgress.value = false;
  }
}

function cancelRestore() {
  showRestoreDialog.value = false;
  pendingBackupFile = null;
  backupManifest.value = null;
}

async function handleClearAll() {
  if (!confirm('确定要清除所有数据吗？此操作不可撤销！')) return;
  if (!confirm('再次确认：这将删除所有固件、设备、操作记录和设置。')) return;

  try {
    await db.delete();
    await db.open();
    await settingsService.reset();
    settings.value = await settingsService.getAll();
    showMessage('所有数据已清除', 'success');
  } catch (err) {
    showMessage(`清除失败: ${err}`, 'error');
  }
}

function showMessage(msg: string, type: 'success' | 'error') {
  message.value = msg;
  messageType.value = type;
  setTimeout(() => {
    message.value = '';
  }, 5000);
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN');
}
</script>

<style scoped>
.settings-view {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
}

.settings-view h2 {
  margin-bottom: 24px;
}

.settings-section {
  margin-bottom: 32px;
  padding: 20px;
  background: #f5f5f5;
  border-radius: 8px;
}

.settings-section h3 {
  margin: 0 0 16px 0;
  font-size: 18px;
}

.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  border-bottom: 1px solid #e0e0e0;
}

.setting-item:last-child {
  border-bottom: none;
}

.setting-info {
  flex: 1;
}

.setting-info label {
  display: block;
  font-weight: 500;
  margin-bottom: 4px;
}

.setting-desc {
  font-size: 13px;
  color: #666;
  margin: 0;
}

.setting-item select {
  padding: 6px 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: white;
}

.button-group {
  display: flex;
  gap: 8px;
}

.btn-primary {
  padding: 8px 16px;
  background: #1976d2;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-primary:hover:not(:disabled) {
  background: #1565c0;
}

.btn-primary:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.btn-secondary {
  padding: 8px 16px;
  background: white;
  color: #333;
  border: 1px solid #ccc;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-secondary:hover:not(.disabled) {
  background: #f0f0f0;
}

.btn-secondary.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-danger {
  padding: 8px 16px;
  background: #d32f2f;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-danger:hover {
  background: #c62828;
}

.message {
  position: fixed;
  bottom: 20px;
  right: 20px;
  padding: 12px 20px;
  border-radius: 4px;
  font-size: 14px;
  animation: slideIn 0.3s ease-out;
}

.message.success {
  background: #4caf50;
  color: white;
}

.message.error {
  background: #f44336;
  color: white;
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: white;
  border-radius: 8px;
  padding: 24px;
  max-width: 500px;
  width: 90%;
  max-height: 80vh;
  overflow-y: auto;
}

.dialog h3 {
  margin: 0 0 16px 0;
}

.manifest-info {
  background: #f5f5f5;
  padding: 16px;
  border-radius: 4px;
  margin-bottom: 16px;
}

.manifest-info p {
  margin: 8px 0;
}

.manifest-info ul {
  margin: 8px 0;
  padding-left: 20px;
}

.dialog-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  align-items: center;
}

.conflict-select {
  margin-right: auto;
  padding: 6px 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
}
</style>
