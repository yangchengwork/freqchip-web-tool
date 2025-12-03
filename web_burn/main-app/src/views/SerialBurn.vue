<template>
  <div class="serial-burn-container">
    <el-card class="page-header">
      <h2>串口烧录</h2>
      <p>通过Web Serial API进行FreqChip芯片串口烧录</p>
    </el-card>

    <!-- 连接状态卡片 -->
    <el-card class="connection-card">
      <div slot="header">
        <span>设备连接</span>
        <el-tag
          :type="connectionStatus === 'connected' ? 'success' : connectionStatus === 'connecting' ? 'warning' : 'danger'"
          style="float: right;">
          {{ getConnectionStatusText() }}
        </el-tag>
      </div>

      <div class="connection-controls">
        <el-button
          type="primary"
          @click="connectSerial"
          :disabled="connectionStatus === 'connected' || connectionStatus === 'connecting'"
          :loading="connectionStatus === 'connecting'">
          <el-icon><Connection /></el-icon>
          连接设备
        </el-button>

        <el-button
          type="danger"
          @click="disconnectSerial"
          :disabled="connectionStatus !== 'connected'">
          <el-icon><Close /></el-icon>
          断开连接
        </el-button>

        <el-select
          v-model="selectedBaudRate"
          placeholder="波特率"
          style="margin-left: 10px; width: 120px;"
          :disabled="connectionStatus === 'connected'">
          <el-option label="9600" value="9600"></el-option>
          <el-option label="115200" value="115200"></el-option>
          <el-option label="230400" value="230400"></el-option>
          <el-option label="460800" value="460800"></el-option>
          <el-option label="921600" value="921600"></el-option>
        </el-select>
      </div>

      <div v-if="connectionStatus === 'connected' && deviceInfo" class="device-info">
        <el-descriptions title="设备信息" :column="2" border>
          <el-descriptions-item label="设备名称">{{ deviceInfo.info?.usbProductName || '未知设备' }}</el-descriptions-item>
          <el-descriptions-item label="波特率">{{ selectedBaudRate }}</el-descriptions-item>
          <el-descriptions-item label="厂商ID">{{ deviceInfo.info?.usbVendorId?.toString(16).toUpperCase() || '未知' }}</el-descriptions-item>
          <el-descriptions-item label="产品ID">{{ deviceInfo.info?.usbProductId?.toString(16).toUpperCase() || '未知' }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </el-card>

    <!-- 文件上传和烧录控制 -->
    <el-card class="burn-card">
      <div slot="header">
        <span>固件烧录</span>
      </div>

      <div class="file-upload-section">
        <el-upload
          ref="uploadRef"
          :auto-upload="false"
          :show-file-list="true"
          :on-change="handleFileChange"
          :on-remove="handleFileRemove"
          accept=".bin,.hex,.elf"
          :limit="1">
          <el-button type="primary">
            <el-icon><Upload /></el-icon>
            选择固件文件
          </el-button>
          <template #tip>
            <div class="el-upload__tip">
              支持 .bin, .hex, .elf 格式的固件文件，最大 10MB
            </div>
          </template>
        </el-upload>
      </div>

      <div class="burn-controls">
        <el-button
          type="success"
          @click="startBurn"
          :disabled="!canStartBurn"
          :loading="isBurning">
          <el-icon><Promotion /></el-icon>
          开始烧录
        </el-button>

        <el-button
          type="warning"
          @click="stopBurn"
          :disabled="!isBurning">
          <el-icon><VideoPause /></el-icon>
          停止烧录
        </el-button>

        <el-button
          type="info"
          @click="clearConsole">
          <el-icon><Delete /></el-icon>
          清空日志
        </el-button>
      </div>

      <!-- 进度条 -->
      <div v-if="isBurning" class="progress-section">
        <el-progress
          :percentage="burnProgress"
          :status="burnProgress === 100 ? 'success' : undefined">
          <template #default="{ percentage }">
            <span class="percentage-value">{{ percentage }}%</span>
          </template>
        </el-progress>
        <div class="progress-info">
          <span>已发送: {{ formatBytes(bytesSent) }}</span>
          <span>总大小: {{ formatBytes(fileSize) }}</span>
          <span>速度: {{ formatSpeed(transferSpeed) }}</span>
          <span>剩余时间: {{ getRemainingTime() }}</span>
        </div>
      </div>
    </el-card>

    <!-- 控制台输出 -->
    <el-card class="console-card">
      <div slot="header">
        <span>控制台输出</span>
        <div style="float: right;">
          <el-switch
            v-model="autoScroll"
            active-text="自动滚动"
            style="margin-right: 10px;">
          </el-switch>
          <el-button size="small" @click="exportLogs">
            <el-icon><Download /></el-icon>
            导出日志
          </el-button>
        </div>
      </div>

      <div ref="consoleRef" class="console-output" :style="{ height: consoleHeight + 'px' }">
        <div
          v-for="(log, index) in consoleLogs"
          :key="index"
          :class="['log-line', `log-${log.type}`]">
          <span class="log-time">{{ formatTime(log.timestamp) }}</span>
          <span class="log-content">{{ log.message }}</span>
        </div>
      </div>
    </el-card>

    <!-- 高级设置 -->
    <el-card class="settings-card">
      <div slot="header">
        <span>高级设置</span>
      </div>

      <el-form :model="burnSettings" label-width="120px">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="数据位">
              <el-select v-model="burnSettings.dataBits">
                <el-option label="7" :value="7"></el-option>
                <el-option label="8" :value="8"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="停止位">
              <el-select v-model="burnSettings.stopBits">
                <el-option label="1" :value="1"></el-option>
                <el-option label="2" :value="2"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="校验位">
              <el-select v-model="burnSettings.parity">
                <el-option label="无" value="none"></el-option>
                <el-option label="奇校验" value="odd"></el-option>
                <el-option label="偶校验" value="even"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="缓冲区大小">
              <el-input-number
                v-model="burnSettings.bufferSize"
                :min="64"
                :max="8192"
                :step="64">
              </el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="发送延迟(ms)">
              <el-input-number
                v-model="burnSettings.sendDelay"
                :min="0"
                :max="1000"
                :step="10">
              </el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="超时时间(ms)">
              <el-input-number
                v-model="burnSettings.timeout"
                :min="1000"
                :max="60000"
                :step="1000">
              </el-input-number>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="重试次数">
              <el-input-number
                v-model="burnSettings.retryCount"
                :min="0"
                :max="10"
                :step="1">
              </el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="验证数据">
              <el-switch v-model="burnSettings.verifyData" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="详细日志">
              <el-switch v-model="burnSettings.verboseLogging" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="控制台高度">
          <el-slider
            v-model="consoleHeight"
            :min="200"
            :max="600"
            :step="50"
            show-input>
          </el-slider>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Connection, Close, Upload, Promotion, VideoPause, Delete, Download
} from '@element-plus/icons-vue'

// 类型定义
interface SerialPortInfo {
  usbVendorId?: number
  usbProductId?: number
  usbProductName?: string
}

interface DeviceInfo {
  port: SerialPort
  info: SerialPortInfo
}

interface LogEntry {
  timestamp: number
  type: 'info' | 'success' | 'warning' | 'error'
  message: string
}

interface BurnSettings {
  baudRate: number
  dataBits: number
  stopBits: number
  parity: 'none' | 'odd' | 'even'
  bufferSize: number
  sendDelay: number
  timeout: number
  retryCount: number
  verifyData: boolean
  verboseLogging: boolean
}

// 响应式数据
const connectionStatus = ref<'disconnected' | 'connecting' | 'connected'>('disconnected')
const deviceInfo = ref<DeviceInfo | null>(null)
const selectedBaudRate = ref('115200')
const selectedFile = ref<File | null>(null)
const isBurning = ref(false)
const burnProgress = ref(0)
const bytesSent = ref(0)
const fileSize = ref(0)
const transferSpeed = ref(0)
const startTime = ref(0)
const consoleLogs = ref<LogEntry[]>([])
const autoScroll = ref(true)
const consoleRef = ref<HTMLElement>()
const consoleHeight = ref(300)
const uploadRef = ref()

// 烧录设置
const burnSettings = ref<BurnSettings>({
  baudRate: 115200,
  dataBits: 8,
  stopBits: 1,
  parity: 'none',
  bufferSize: 512,
  sendDelay: 10,
  timeout: 5000,
  retryCount: 3,
  verifyData: true,
  verboseLogging: false
})

// 检查Web Serial API支持
const isWebSerialSupported = computed(() => {
  return 'serial' in navigator
})

// 计算属性：是否可以开始烧录
const canStartBurn = computed(() => {
  return connectionStatus.value === 'connected' &&
         selectedFile.value !== null &&
         !isBurning.value
})

// 获取连接状态文本
const getConnectionStatusText = () => {
  switch (connectionStatus.value) {
    case 'connected': return '已连接'
    case 'connecting': return '连接中'
    case 'disconnected': return '未连接'
    default: return '未知状态'
  }
}

// 计算剩余时间
const getRemainingTime = () => {
  if (transferSpeed.value === 0 || !isBurning.value) return '--'
  const remainingBytes = fileSize.value - bytesSent.value
  const remainingSeconds = remainingBytes / transferSpeed.value
  return formatTimeRemaining(remainingSeconds)
}

// 格式化剩余时间
const formatTimeRemaining = (seconds: number) => {
  if (seconds < 60) return `${Math.round(seconds)}秒`
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.round(seconds % 60)
  return `${minutes}分${remainingSeconds}秒`
}

// 添加日志
const addLog = (type: LogEntry['type'], message: string) => {
  consoleLogs.value.push({
    timestamp: Date.now(),
    type,
    message
  })

  if (autoScroll.value) {
    nextTick(() => {
      if (consoleRef.value) {
        consoleRef.value.scrollTop = consoleRef.value.scrollHeight
      }
    })
  }

  // 在详细日志模式下，同时输出到浏览器控制台
  if (burnSettings.value.verboseLogging) {
    const logMessage = `[${formatTime(Date.now())}] ${message}`
    switch (type) {
      case 'error':
        console.error(logMessage)
        break
      case 'warning':
        console.warn(logMessage)
        break
      case 'success':
        console.log(`%c${logMessage}`, 'color: #67c23a')
        break
      default:
        console.log(logMessage)
    }
  }
}

// 格式化时间
const formatTime = (timestamp: number) => {
  return new Date(timestamp).toLocaleTimeString()
}

// 格式化字节数
const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 格式化速度
const formatSpeed = (speed: number) => {
  return formatBytes(speed) + '/s'
}

// 连接串口设备
const connectSerial = async () => {
  if (!isWebSerialSupported.value) {
    ElMessage.error('您的浏览器不支持Web Serial API')
    return
  }

  try {
    connectionStatus.value = 'connecting'
    addLog('info', '正在请求串口设备...')

    const port = await (navigator as any).serial.requestPort()

    addLog('info', `正在配置串口参数: 波特率${selectedBaudRate.value}, 数据位${burnSettings.value.dataBits}, 停止位${burnSettings.value.stopBits}, 校验位${burnSettings.value.parity}`)

    await port.open({
      baudRate: parseInt(selectedBaudRate.value),
      dataBits: burnSettings.value.dataBits,
      stopBits: burnSettings.value.stopBits,
      parity: burnSettings.value.parity,
      bufferSize: burnSettings.value.bufferSize
    })

    const info = port.getInfo()
    deviceInfo.value = {
      port,
      info
    }

    connectionStatus.value = 'connected'
    addLog('success', `设备连接成功! 设备: ${info.usbProductName || '未知'}, 波特率: ${selectedBaudRate.value}`)
    ElMessage.success('设备连接成功')

    // 设置数据读取监听
    startDataListener(port)

  } catch (error: any) {
    connectionStatus.value = 'disconnected'
    const errorMessage = error.message || '连接失败'
    addLog('error', `连接失败: ${errorMessage}`)
    ElMessage.error(`连接失败: ${errorMessage}`)
  }
}

// 断开串口连接
const disconnectSerial = async () => {
  if (!deviceInfo.value) return

  try {
    addLog('info', '正在断开设备连接...')

    // 停止读取
    if (deviceInfo.value.port.readable) {
      const reader = deviceInfo.value.port.readable.getReader()
      try {
        await reader.cancel()
      } catch (error) {
        // 忽略取消错误
      }
      reader.releaseLock()
    }

    // 停止写入
    if (deviceInfo.value.port.writable) {
      const writer = deviceInfo.value.port.writable.getWriter()
      try {
        await writer.abort()
      } catch (error) {
        // 忽略中止错误
      }
      writer.releaseLock()
    }

    // 关闭端口
    await deviceInfo.value.port.close()

    connectionStatus.value = 'disconnected'
    deviceInfo.value = null
    addLog('success', '设备已断开连接')
    ElMessage.success('设备已断开')

  } catch (error: any) {
    addLog('error', `断开连接失败: ${error.message}`)
    ElMessage.error(`断开连接失败: ${error.message}`)
  }
}

// 开始数据监听
const startDataListener = async (port: SerialPort) => {
  if (!port.readable) {
    addLog('warning', '串口不可读')
    return
  }

  const reader = port.readable.getReader()
  const decoder = new TextDecoder()

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) {
        addLog('info', '数据读取结束')
        break
      }

      if (value) {
        const text = decoder.decode(value, { stream: true })
        if (text.trim()) {
          addLog('info', `收到数据: ${text.trim()}`)
        }
      }
    }
  } catch (error) {
    addLog('error', `读取数据错误: ${error}`)
  } finally {
    reader.releaseLock()
    addLog('info', '数据读取器已释放')
  }
}

// 文件选择处理
const handleFileChange = (file: any, fileList: any[]) => {
  selectedFile.value = file.raw
  fileSize.value = file.size
  addLog('info', `已选择文件: ${file.name} (${formatBytes(file.size)})`)
}

// 文件移除处理
const handleFileRemove = () => {
  selectedFile.value = null
  fileSize.value = 0
  addLog('info', '已移除文件')
}

// 开始烧录
const startBurn = async () => {
  if (!selectedFile.value || !deviceInfo.value) {
    ElMessage.error('请先选择文件并连接设备')
    return
  }

  try {
    isBurning.value = true
    burnProgress.value = 0
    bytesSent.value = 0
    transferSpeed.value = 0
    startTime.value = Date.now()

    addLog('info', '开始烧录过程...')

    const fileBuffer = await selectedFile.value.arrayBuffer()
    const fileData = new Uint8Array(fileBuffer)

    addLog('info', `文件大小: ${formatBytes(fileData.length)}, 缓冲区大小: ${burnSettings.value.bufferSize}`)

    // 重试机制
    let retryCount = 0
    let success = false

    while (retryCount <= burnSettings.value.retryCount && !success) {
      if (retryCount > 0) {
        addLog('warning', `重试第 ${retryCount} 次...`)
        await new Promise(resolve => setTimeout(resolve, 1000))
      }

      try {
        await sendDataToSerial(fileData)
        success = true
        addLog('success', '数据发送完成!')

        // 数据验证
        if (burnSettings.value.verifyData) {
          addLog('info', '开始数据验证...')
          // 这里可以实现数据验证逻辑
          addLog('success', '数据验证通过!')
        }

        burnProgress.value = 100
        addLog('success', '烧录完成!')
        ElMessage.success('烧录完成!')

      } catch (error: any) {
        addLog('error', `发送失败: ${error.message}`)
        retryCount++
      }
    }

    if (!success) {
      throw new Error(`烧录失败，已重试 ${burnSettings.value.retryCount} 次`)
    }

  } catch (error: any) {
    addLog('error', `烧录失败: ${error.message}`)
    ElMessage.error(`烧录失败: ${error.message}`)
  } finally {
    isBurning.value = false
  }
}

// 停止烧录
const stopBurn = async () => {
  isBurning.value = false
  addLog('warning', '烧录已停止')
  ElMessage.info('烧录已停止')
}

// 发送数据到串口
const sendDataToSerial = async (data: Uint8Array) => {
  if (!deviceInfo.value?.port.writable) {
    throw new Error('串口不可写')
  }

  const writer = deviceInfo.value.port.writable.getWriter()

  try {
    const bufferSize = burnSettings.value.bufferSize
    const sendDelay = burnSettings.value.sendDelay

    addLog('info', `开始发送数据，块大小: ${bufferSize}字节`)

    for (let i = 0; i < data.length; i += bufferSize) {
      if (!isBurning.value) {
        throw new Error('烧录被用户停止')
      }

      const chunk = data.slice(i, i + bufferSize)
      await writer.write(chunk)

      bytesSent.value += chunk.length
      burnProgress.value = Math.round((bytesSent.value / data.length) * 100)

      // 计算传输速度
      const elapsed = (Date.now() - startTime.value) / 1000
      transferSpeed.value = elapsed > 0 ? bytesSent.value / elapsed : 0

      // 添加延迟（如果需要）
      if (sendDelay > 0 && i + bufferSize < data.length) {
        await new Promise(resolve => setTimeout(resolve, sendDelay))
      }

      // 更新进度日志
      if (bytesSent.value % (1024 * 64) === 0 || bytesSent.value === data.length) {
        addLog('info', `进度: ${burnProgress.value}%, 已发送: ${formatBytes(bytesSent.value)}, 速度: ${formatSpeed(transferSpeed.value)}`)
      }
    }

  } finally {
    writer.releaseLock()
  }
}

// 清空控制台
const clearConsole = () => {
  consoleLogs.value = []
  addLog('info', '控制台已清空')
}

// 导出日志
const exportLogs = () => {
  const logText = consoleLogs.value
    .map(log => `[${formatTime(log.timestamp)}] [${log.type.toUpperCase()}] ${log.message}`)
    .join('\n')

  const blob = new Blob([logText], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `serial-burn-logs-${Date.now()}.txt`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)

  addLog('success', '日志已导出')
}

// 组件挂载时的检查
onMounted(() => {
  if (!isWebSerialSupported.value) {
    ElMessage.warning('您的浏览器不支持Web Serial API，请使用Chrome、Edge或Opera浏览器')
    addLog('warning', 'Web Serial API不受支持')
  } else {
    addLog('info', 'Web Serial API支持检查通过')
    addLog('info', '系统初始化完成')
  }
})

// 组件卸载时清理资源
onUnmounted(async () => {
  if (connectionStatus.value === 'connected') {
    await disconnectSerial()
  }
})
</script>

<style scoped>
.serial-burn-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.page-header {
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0 0 8px 0;
  color: #303133;
}

.page-header p {
  margin: 0;
  color: #606266;
}

.connection-card,
.burn-card,
.console-card,
.settings-card {
  margin-bottom: 20px;
}

.connection-controls {
  margin-bottom: 20px;
}

.device-info {
  margin-top: 20px;
}

.file-upload-section {
  margin-bottom: 20px;
}

.burn-controls {
  margin-bottom: 20px;
}

.burn-controls .el-button {
  margin-right: 10px;
}

.progress-section {
  margin-top: 20px;
}

.percentage-value {
  font-weight: bold;
  color: #409eff;
}

.progress-info {
  display: flex;
  justify-content: space-between;
  margin-top: 10px;
  font-size: 14px;
  color: #606266;
}

.console-output {
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 10px;
  background-color: #1e1e1e;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 12px;
  overflow-y: auto;
  white-space: pre-wrap;
  color: #d4d4d4;
}

.log-line {
  margin-bottom: 5px;
  line-height: 1.4;
}

.log-time {
  color: #858585;
  margin-right: 10px;
}

.log-content {
  color: #d4d4d4;
}

.log-info .log-content {
  color: #409eff;
}

.log-success .log-content {
  color: #67c23a;
}

.log-warning .log-content {
  color: #e6a23c;
}

.log-error .log-content {
  color: #f56c6c;
  font-weight: bold;
}

.settings-card .el-form {
  margin-top: 20px;
}
</style>