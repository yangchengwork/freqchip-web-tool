<template>
  <div class="burn-view">
    <h2>串口烧录</h2>

    <div v-if="!serialSupported" class="warning">
      当前浏览器不支持 Web Serial API。请使用 Chrome/Edge 并启用 HTTPS。
    </div>

    <div v-else class="burn-form">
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

      <div class="form-group">
        <label>
          <input type="checkbox" v-model="chipErase" />
          整片擦除
        </label>
      </div>

      <div class="form-group">
        <label>
          <input type="checkbox" v-model="autoRestart" />
          烧录后自动重启
        </label>
      </div>

      <div class="actions">
        <button
          class="start-btn"
          :disabled="!canStart"
          @click="startBurn"
        >
          开始烧录
        </button>
        <button
          v-if="isRunning"
          class="cancel-btn"
          @click="cancelBurn"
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
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSessionStore } from '../stores/session'
import { OperationCoordinator } from '../engine/coordinator'
import { resourcePackageRepo } from '../db/repositories/resourcePackage'
import { firmwareRepo } from '../db/repositories/firmware'
import { computeSHA256 } from '../services/crypto'
import type { BurnConfig, BurnStep } from '../contracts'

const store = useSessionStore()
const serialSupported = ref(true)
const selectedChipId = ref('')
const firmwareFile = ref<File | null>(null)
const firmwareData = ref<Uint8Array | null>(null)
const chipErase = ref(false)
const autoRestart = ref(false)
let coordinator: OperationCoordinator | null = null

const currentStep = computed(() => store.currentStep)
const progress = computed(() => store.progress)
const progressPercent = computed(() => store.progressPercent)
const logs = computed(() => store.logs)
const isRunning = computed(() => store.connectionStatus === 'busy')

const canStart = computed(() => {
  return selectedChipId.value && firmwareData.value && !isRunning.value
})

function stepLabel(step: BurnStep): string {
  const labels: Record<BurnStep, string> = {
    Handshake: '握手',
    StorageStatus: '检查存储状态',
    BaudChange: '切换波特率',
    FlashUnprotect: '解保护',
    Erase: '擦除',
    WriteFlash: '写入固件',
    FlashProtect: '恢复保护',
    CrcVerify: 'CRC 校验',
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

async function handleFirmwareSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  firmwareFile.value = file
  const buffer = await file.arrayBuffer()
  firmwareData.value = new Uint8Array(buffer)
}

async function startBurn() {
  if (!canStart.value || !firmwareData.value) return

  store.setConnectionStatus('busy')
  store.logs = []

  // Get resource package for selected chip
  const packages = await resourcePackageRepo.findByChipId(selectedChipId.value)
  if (packages.length === 0) {
    store.addLog('error', `未找到 ${selectedChipId.value} 的资源包，请先导入`)
    store.setConnectionStatus('disconnected')
    return
  }

  const resourcePackage = packages[0]
  const ramcodeData = new Uint8Array(resourcePackage.data)
  // TODO: Parse resource package to extract RamcodeData
  // For now, use a placeholder
  const ramcode = {
    handshake: 'freqchip',
    bps_index: 11,
    max_packet_size: 256,
    flash_start_address: 0,
    flash_support_chip_erase: true,
    flash_unprotect: { bytes: new Uint8Array(), download_address: 0, execution_address: 0, crc32: 0 },
    flash_protect: { bytes: new Uint8Array(), download_address: 0, execution_address: 0, crc32: 0 },
    use_ramcode_crc32: false,
    crc32_ramcode: null,
    crc32_ramcode_load_size_address: 0,
    crc32_result_address: 0,
  }

  const config: BurnConfig = {
    chip_id: selectedChipId.value,
    baud_rate_index: ramcode.bps_index,
    firmware_start_address: ramcode.flash_start_address,
    chip_erase: chipErase.value,
    erase_length: firmwareData.value.length,
    auto_restart: autoRestart.value,
    ramcode,
  }

  coordinator = new OperationCoordinator()
  await coordinator.init()

  coordinator.setCallbacks({
    onStepChange: (step) => store.setStep(step),
    onProgress: (done, total) => store.setProgress(done, total),
    onLog: (level, message) => store.addLog(level, message),
    onFinished: (success, error) => {
      store.setConnectionStatus('disconnected')
      if (error) {
        store.addLog('error', `烧录失败: ${error}`)
      } else {
        store.addLog('info', '烧录成功')
      }
    },
  })

  try {
    await coordinator.startBurn(config, firmwareData.value)
  } catch (err) {
    store.addLog('error', `启动失败: ${err}`)
    store.setConnectionStatus('disconnected')
  }
}

function cancelBurn() {
  coordinator?.cancel()
}

onMounted(() => {
  serialSupported.value = 'serial' in navigator
})

onUnmounted(() => {
  coordinator?.terminate()
})
</script>

<style scoped>
.burn-view {
  max-width: 800px;
  margin: 0 auto;
}

.burn-view h2 {
  margin-bottom: 24px;
}

.warning {
  background: #fff3e0;
  border: 1px solid #ffb74d;
  border-radius: 4px;
  padding: 16px;
  color: #e65100;
}

.burn-form {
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

.log-list .info .level {
  color: #4fc3f7;
}

.log-list .warn .level {
  color: #ffb74d;
}

.log-list .error .level {
  color: #ef5350;
}
</style>
