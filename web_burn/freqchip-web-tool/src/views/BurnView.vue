<template>
  <div class="burn-view">
    <h2>串口烧录</h2>

    <div v-if="!serialSupported" class="warning">
      当前浏览器不支持 Web Serial API。请使用 Chrome/Edge 并通过 HTTPS 或 localhost 访问。
    </div>

    <div v-else class="burn-form">
      <!-- 设备连接 -->
      <div class="section">
        <h3>1. 连接设备</h3>
        <div class="connect-row">
          <button
            v-if="!portConnected"
            class="connect-btn"
            @click="connectDevice"
          >
            选择串口
          </button>
          <div v-else class="port-info">
            <span class="port-connected-icon">●</span>
            <span v-if="portInfo.usbVendorId">
              USB {{ hexStr(portInfo.usbVendorId) }}:{{ hexStr(portInfo.usbProductId) }}
            </span>
            <span v-else>串口已连接</span>
            <button class="disconnect-btn" @click="disconnectDevice">断开</button>
          </div>
        </div>
      </div>

      <!-- 烧录配置 -->
      <div class="section">
        <h3>2. 烧录配置</h3>

        <div class="form-group">
          <label>芯片型号</label>
          <select v-model="selectedChipId">
            <option value="">请选择芯片</option>
            <option value="FR303x">FR303x</option>
            <option value="FR8000">FR8000</option>
          </select>
        </div>

        <div v-if="selectedChipId" class="form-group">
          <label>资源包</label>
          <div v-if="packReady" class="pack-info">
            {{ pack?.source === 'builtin' ? '站点内置' : '本浏览器已导入' }} v{{ pack?.version }}
          </div>
          <div v-else-if="packMissing" class="pack-missing">
            缺少 {{ selectedChipId }} 资源包，无法烧录。
            <router-link to="/?tab=resources">去「工作台 → 资源包」导入</router-link>
          </div>
          <div v-else class="file-info">正在检查资源包…</div>
        </div>

        <div class="form-group">
          <label>固件文件</label>
          <input type="file" accept=".bin,.hex" @change="handleFirmwareSelect" />
          <div v-if="firmwareFile" class="file-info">
            {{ firmwareFile.name }} ({{ formatSize(firmwareFile.size) }})
          </div>
        </div>

        <div class="form-group checkbox-group">
          <label>
            <input type="checkbox" v-model="chipErase" />
            整片擦除
          </label>
          <label>
            <input type="checkbox" v-model="autoRestart" />
            烧录后自动重启
          </label>
        </div>
      </div>

      <!-- 操作 -->
      <div class="section">
        <h3>3. 开始烧录</h3>
        <div class="actions">
          <button
            class="start-btn"
            :disabled="!canStart"
            @click="startBurn"
          >
            {{ isRunning ? '烧录中...' : '开始烧录' }}
          </button>
          <button
            v-if="isRunning"
            class="cancel-btn"
            @click="cancelBurn"
          >
            取消
          </button>
        </div>
        <div v-if="!canStart && !isRunning" class="hint">
          <span v-if="!portConnected">请先选择串口</span>
          <span v-else-if="!selectedChipId">请选择芯片型号</span>
          <span v-else-if="!firmwareData">请选择固件文件</span>
          <span v-else-if="packMissing">缺少 {{ selectedChipId }} 资源包</span>
          <span v-else-if="!packReady">正在检查资源包…</span>
        </div>
      </div>

      <!-- 进度 -->
      <div v-if="currentStep" class="progress-section">
        <div class="step-indicator">
          当前步骤: {{ stepLabel(currentStep) }}
        </div>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
        </div>
        <div class="progress-text">
          {{ formatSize(progress.bytesDone) }} / {{ formatSize(progress.bytesTotal) }} ({{ progressPercent }}%)
        </div>
      </div>

      <!-- 日志 -->
      <div v-if="logs.length > 0" class="log-section">
        <h3>日志</h3>
        <div class="log-list" ref="logListEl">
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
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useSessionStore } from '../stores/session'
import { OperationCoordinator } from '../engine/coordinator'
import { resolveRamcodeBundle, type ResolvedRamcode } from '../services'
import type { BurnConfig, BurnStep } from '../contracts'
import type { PortInfo } from '../transport/serial'

const store = useSessionStore()
const serialSupported = ref(true)
const portConnected = ref(false)
const portInfo = ref<PortInfo>({})
const selectedChipId = ref('')
const firmwareFile = ref<File | null>(null)
const firmwareData = ref<Uint8Array | null>(null)
const chipErase = ref(false)
const autoRestart = ref(false)
const logListEl = ref<HTMLElement | null>(null)
let coordinator: OperationCoordinator | null = null
// 所选芯片的资源包：null 表示尚未查完，ramcode 为 null 表示缺失
const pack = ref<ResolvedRamcode | null>(null)
const packReady = computed(() => pack.value?.ramcode != null)
const packMissing = computed(() => pack.value !== null && pack.value.ramcode === null)
let packLookup = 0

const currentStep = computed(() => store.currentStep)
const progress = computed(() => store.progress)
const progressPercent = computed(() => store.progressPercent)
const logs = computed(() => store.logs)
const isRunning = computed(() => store.connectionStatus === 'busy')

const canStart = computed(() => {
  return portConnected.value && selectedChipId.value && firmwareData.value && packReady.value && !isRunning.value
})

// 丢弃过期的查询结果，避免快速切换芯片时旧结果覆盖新结果
watch(selectedChipId, async (chipId) => {
  const lookup = ++packLookup
  pack.value = null
  if (!chipId) return
  const resolved = await resolveRamcodeBundle(chipId)
  if (lookup === packLookup) pack.value = resolved
})

// Auto-scroll log
watch(logs, () => {
  nextTick(() => {
    if (logListEl.value) {
      logListEl.value.scrollTop = logListEl.value.scrollHeight
    }
  })
}, { deep: true })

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

function hexStr(n?: number): string {
  if (n === undefined) return ''
  return n.toString(16).toUpperCase().padStart(4, '0')
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('zh-CN')
}

async function connectDevice() {
  if (!coordinator) {
    coordinator = new OperationCoordinator()
    store.addLog('info', '正在初始化引擎...')
    await coordinator.init()
    store.addLog('info', '引擎就绪')
  }
  try {
    const info = await coordinator.requestPort()
    portInfo.value = info
    portConnected.value = true
    store.addLog('info', '串口已选择')
  } catch (err) {
    store.addLog('error', `选择串口失败: ${err}`)
  }
}

function disconnectDevice() {
  coordinator?.disconnectPort()
  portConnected.value = false
  portInfo.value = {}
  store.addLog('info', '串口已断开')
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
  if (!canStart.value || !firmwareData.value || !coordinator) return

  // Ensure engine is initialized
  if (!coordinator.hasPort()) {
    store.addLog('error', '请先选择串口')
    return
  }

  // Resolve again right before starting: the pack may have been removed since the status was shown
  const chipId = selectedChipId.value
  const resolved = await resolveRamcodeBundle(chipId)
  pack.value = resolved
  if (!resolved.ramcode) {
    store.addLog('error', `缺少 ${chipId} 资源包，无法烧录。请先在「工作台 → 资源包」导入`)
    return
  }
  const packSource = resolved.source === 'builtin' ? '站点内置' : '已导入'

  store.setConnectionStatus('busy')
  store.logs = []
  store.addLog('info', `开始烧录流程（${chipId} 资源包 v${resolved.version}，${packSource}）`)
  store.addLog('info', '等待设备握手响应...')

  const config: BurnConfig = {
    chip_id: chipId,
    baud_rate_index: resolved.ramcode.bps_index,
    firmware_start_address: resolved.ramcode.flash_start_address,
    chip_erase: chipErase.value,
    erase_length: firmwareData.value.length,
    auto_restart: autoRestart.value,
    ramcode: resolved.ramcode,
  }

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
  gap: 24px;
}

.section {
  padding: 16px;
  background: #fafafa;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
}

.section h3 {
  margin: 0 0 12px 0;
  font-size: 15px;
  color: #333;
}

.connect-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.connect-btn {
  padding: 10px 20px;
  background: #43a047;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.connect-btn:hover {
  background: #388e3c;
}

.port-info {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  background: #e8f5e9;
  border: 1px solid #a5d6a7;
  border-radius: 4px;
  font-size: 14px;
}

.port-connected-icon {
  color: #43a047;
  font-size: 12px;
}

.disconnect-btn {
  padding: 4px 12px;
  background: #ef5350;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  margin-left: 8px;
}

.disconnect-btn:hover {
  background: #d32f2f;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}

.form-group label {
  font-weight: 500;
  font-size: 14px;
}

.form-group select,
.form-group input[type="file"] {
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
}

.checkbox-group {
  flex-direction: row;
  gap: 20px;
}

.checkbox-group label {
  font-weight: normal;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.file-info {
  font-size: 13px;
  color: #666;
}

.pack-info {
  font-size: 13px;
  color: #2e7d32;
}

.pack-missing {
  font-size: 13px;
  color: #e65100;
}

.pack-missing a {
  color: #1976d2;
  margin-left: 6px;
}

.actions {
  display: flex;
  gap: 12px;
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

.start-btn:not(:disabled):hover {
  background: #1565c0;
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

.hint {
  margin-top: 8px;
  font-size: 13px;
  color: #999;
}

.progress-section {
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
  margin-top: 0;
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
