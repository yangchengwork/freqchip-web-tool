<template>
  <div class="ble-ota-view">
    <h2>BLE OTA 升级</h2>

    <div v-if="!bleSupported" class="warning">
      当前浏览器不支持 Web Bluetooth API。请使用 Chrome/Edge 并启用 HTTPS。
    </div>

    <div v-else-if="!protocolConfigured" class="warning">
      BLE OTA 协议资源未配置。请先在「资源包」页面导入对应芯片的 BLE OTA 资源包。
    </div>

    <div v-else class="ble-form">
      <div class="form-group">
        <label>芯片型号</label>
        <select v-model="selectedChipId">
          <option value="">请选择芯片</option>
          <option value="FR303x">FR303x</option>
          <option value="FR8000">FR8000</option>
        </select>
      </div>

      <div class="form-group">
        <label>固件文件</label>
        <input type="file" accept=".bin,.hex" @change="handleFirmwareSelect" />
        <div v-if="firmwareFile" class="file-info">
          {{ firmwareFile.name }} ({{ formatSize(firmwareFile.size) }})
        </div>
      </div>

      <div class="actions">
        <button
          class="start-btn"
          :disabled="!canStart"
          @click="startOta"
        >
          开始 OTA
        </button>
        <button
          v-if="isRunning"
          class="cancel-btn"
          @click="cancelOta"
        >
          取消
        </button>
      </div>

      <div v-if="currentStep" class="progress-section">
        <div class="step-indicator">
          当前步骤: {{ stepLabel(currentStep) }}
        </div>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
        </div>
        <div class="progress-text">
          {{ progress.bytesDone }} / {{ progress.bytesTotal }} bytes ({{ progressPercent }}%)
        </div>
      </div>

      <div v-if="logs.length > 0" class="log-section">
        <h3>日志</h3>
        <div class="log-list">
          <div v-for="(log, idx) in logs" :key="idx" :class="log.level">
            <span class="time">{{ formatTime(log.timestamp) }}</span>
            <span class="level">[{{ log.level }}]</span>
            <span class="message">{{ log.message }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { BleOperationCoordinator } from '../engine/bleCoordinator'
import { MockBleTransport } from '../transport/ble'
import type { BleOtaStep, BleOtaConfig } from '../contracts/ble'

const bleSupported = ref('bluetooth' in navigator)
const protocolConfigured = ref(false) // 真实实现中从资源包检查
const selectedChipId = ref('')
const firmwareFile = ref<File | null>(null)
const firmwareData = ref<Uint8Array | null>(null)
const currentStep = ref<BleOtaStep | null>(null)
const progress = ref({ bytesDone: 0, bytesTotal: 0 })
const logs = ref<Array<{ level: string; message: string; timestamp: string }>>([])
let coordinator: BleOperationCoordinator | null = null

const progressPercent = computed(() => {
  if (progress.value.bytesTotal === 0) return 0
  return Math.round((progress.value.bytesDone / progress.value.bytesTotal) * 100)
})

const isRunning = computed(() => coordinator?.getStatus() === 'running')

const canStart = computed(() => {
  return selectedChipId.value && firmwareData.value && !isRunning.value
})

function stepLabel(step: BleOtaStep): string {
  const labels: Record<BleOtaStep, string> = {
    Connect: '连接设备',
    DiscoverServices: '发现服务',
    EnableNotifications: '启用通知',
    EnterOtaMode: '进入 OTA 模式',
    Transfer: '传输数据',
    Verify: '验证',
    Activate: '激活',
    Done: '完成',
  }
  return labels[step] || step
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('zh-CN')
}

function addLog(level: string, message: string) {
  logs.value.push({ level, message, timestamp: new Date().toISOString() })
}

async function handleFirmwareSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  firmwareFile.value = file
  const buffer = await file.arrayBuffer()
  firmwareData.value = new Uint8Array(buffer)
}

async function startOta() {
  if (!canStart.value || !firmwareData.value) return

  currentStep.value = null
  progress.value = { bytesDone: 0, bytesTotal: 0 }
  logs.value = []

  const config: BleOtaConfig = {
    service_uuid: '0000ff00-0000-1000-8000-00805f9b34fb',
    data_char_uuid: '0000ff01-0000-1000-8000-00805f9b34fb',
    control_char_uuid: '0000ff02-0000-1000-8000-00805f9b34fb',
    mtu: 247,
    timeout_ms: 10000,
  }

  const transport = new MockBleTransport()
  coordinator = new BleOperationCoordinator(transport)
  coordinator.setCallbacks({
    onStepChange: (step) => { currentStep.value = step },
    onProgress: (done, total) => { progress.value = { bytesDone: done, bytesTotal: total } },
    onLog: (level, message) => { addLog(level, message) },
    onFinished: (success, error) => {
      if (error) {
        addLog('error', `OTA 失败: ${error}`)
      } else {
        addLog('info', 'OTA 升级成功')
      }
    },
  })

  try {
    await coordinator.startOta(config, firmwareData.value)
  } catch (err) {
    addLog('error', `启动失败: ${err}`)
  }
}

function cancelOta() {
  coordinator?.cancel()
}

onUnmounted(() => {
  coordinator?.terminate()
})
</script>

<style scoped>
.ble-ota-view {
  max-width: 800px;
  margin: 0 auto;
}

.ble-ota-view h2 {
  margin-bottom: 24px;
}

.warning {
  background: #fff3e0;
  border: 1px solid #ffb74d;
  border-radius: 4px;
  padding: 16px;
  color: #e65100;
}

.ble-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-group label {
  font-weight: 500;
}

.form-group select,
.form-group input[type="file"] {
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
}

.file-info {
  font-size: 13px;
  color: #666;
}

.actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}

.start-btn {
  padding: 12px 24px;
  background: #1976d2;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

.start-btn:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.cancel-btn {
  padding: 12px 24px;
  background: #f44336;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

.progress-section {
  margin-top: 24px;
  padding: 16px;
  background: #f5f5f5;
  border-radius: 4px;
}

.step-indicator {
  font-weight: 500;
  margin-bottom: 12px;
}

.progress-bar {
  height: 20px;
  background: #e0e0e0;
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 8px;
}

.progress-fill {
  height: 100%;
  background: #4caf50;
  transition: width 0.3s;
}

.progress-text {
  font-size: 13px;
  color: #666;
}

.log-section {
  margin-top: 24px;
}

.log-section h3 {
  margin-bottom: 12px;
}

.log-list {
  font-family: monospace;
  font-size: 12px;
  background: #263238;
  color: #eceff1;
  padding: 12px;
  border-radius: 4px;
  max-height: 300px;
  overflow-y: auto;
}

.log-list > div {
  padding: 2px 0;
}

.log-list .time {
  color: #78909c;
  margin-right: 8px;
}

.log-list .level {
  margin-right: 8px;
}
</style>
