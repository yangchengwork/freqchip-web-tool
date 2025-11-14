<template>
  <div class="programmer-config-home">
    <!-- 统计信息 -->
    <el-row :gutter="20" class="statistics-row">
      <el-col :span="4" v-for="stat in statistics" :key="stat.key">
        <el-card class="stat-card">
          <div class="stat-content">
            <div class="stat-value">{{ stat.value }}</div>
            <div class="stat-label">{{ stat.label }}</div>
          </div>
          <div class="stat-icon">
            <el-icon :size="24" :color="stat.color">
              <component :is="stat.icon" />
            </el-icon>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 批量控制按钮 -->
    <el-card class="control-card">
      <div class="control-buttons">
        <el-button
          type="primary"
          :icon="Search"
          @click="detectAllDevices"
          :loading="detecting"
        >
          检测所有设备
        </el-button>
        <el-button
          type="success"
          :icon="VideoPlay"
          @click="startBatchBurn"
          :disabled="!canStartBatchBurn"
          :loading="isBatchBurning"
        >
          开始批量烧录
        </el-button>
        <el-button
          type="danger"
          :icon="VideoPause"
          @click="stopBatchBurn"
          :disabled="!isBatchBurning"
        >
          停止烧录
        </el-button>
        <el-button
          type="info"
          :icon="Refresh"
          @click="resetStatistics"
        >
          重置统计
        </el-button>
      </div>
    </el-card>

    <el-row :gutter="20">
      <!-- 左侧：设备槽位管理 -->
      <el-col :lg="14" :md="24">
        <el-card class="device-slots-card">
          <template #header>
            <div class="card-header">
              <span>📱 设备槽位管理</span>
              <el-tag type="info">{{ activeSlots.length }}/{{ totalSlots }}</el-tag>
            </div>
          </template>

          <div class="device-slots-grid">
            <div
              v-for="slot in deviceSlots"
              :key="slot.id"
              :class="['device-slot', `slot-${slot.status}`]"
            >
              <div class="slot-header">
                <span class="slot-number">槽位 {{ slot.id }}</span>
                <StatusIndicator :status="mapSlotStatus(slot.status)" :size="small" />
              </div>
              <div class="slot-content">
                <div class="device-info">
                  <div class="info-item">
                    <span class="label">设备ID:</span>
                    <span class="value">{{ slot.deviceId || '--' }}</span>
                  </div>
                  <div class="info-item">
                    <span class="label">进度:</span>
                    <span class="value">{{ slot.progress }}%</span>
                  </div>
                </div>
                <div class="slot-progress" v-if="slot.status === 'burning'">
                  <el-progress :percentage="slot.progress" :show-text="false" />
                </div>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>

      <!-- 右侧：配置和日志 -->
      <el-col :lg="10" :md="24">
        <!-- 批量配置 -->
        <el-card class="config-card">
          <template #header>
            <span>⚙️ 批量配置</span>
          </template>

          <el-form :model="batchConfig" label-width="100px" size="small">
            <el-form-item label="批量固件">
              <div class="file-upload">
                <el-upload
                  ref="uploadRef"
                  :auto-upload="false"
                  :on-change="handleFileChange"
                  :show-file-list="false"
                  accept=".bin,.hex,.elf"
                >
                  <el-button type="primary">选择文件</el-button>
                </el-upload>
                <div class="file-info" v-if="batchFile">
                  <span>{{ batchFile.name }}</span>
                  <el-button
                    type="text"
                    :icon="Check"
                    @click="verifyFirmware"
                    :loading="verifying"
                  >
                    验证
                  </el-button>
                </div>
              </div>
            </el-form-item>

            <el-form-item label="芯片型号">
              <el-select v-model="batchConfig.chipType" style="width: 100%">
                <el-option label="FR801xH" value="FR801xH" />
                <el-option label="FR801xHA" value="FR801xHA" />
                <el-option label="FR801xHB" value="FR801xHB" />
                <el-option label="FR508x" value="FR508x" />
                <el-option label="FR504x" value="FR504x" />
              </el-select>
            </el-form-item>

            <el-form-item label="烧录模式">
              <el-select v-model="batchConfig.mode" style="width: 100%">
                <el-option label="顺序烧录" value="sequential" />
                <el-option label="并行烧录（4路）" value="parallel" />
                <el-option label="并行烧录（8路）" value="parallel8" />
              </el-select>
            </el-form-item>

            <el-form-item label="超时设置">
              <el-input-number
                v-model="batchConfig.timeout"
                :min="10"
                :max="300"
                style="width: 100%"
              />
              <span class="input-suffix">秒</span>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 待烧录队列 -->
        <el-card class="queue-card">
          <template #header>
            <span>📋 待烧录队列</span>
          </template>
          <div class="burn-queue">
            <div
              v-for="item in burnQueue"
              :key="item.id"
              :class="['queue-item', { active: item.active }]"
            >
              <div class="queue-content">
                <el-icon class="queue-icon">
                  <component :is="getQueueIcon(item.status)" />
                </el-icon>
                <div class="queue-text">
                  <div class="queue-title">{{ item.title }}</div>
                  <div class="queue-desc">{{ item.description }}</div>
                </div>
              </div>
              <div class="queue-progress" v-if="item.status === 'burning'">
                <el-progress :percentage="item.progress" :show-text="false" />
              </div>
            </div>
            <div v-if="burnQueue.length === 0" class="queue-empty">
              等待添加设备到队列...
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 生产日志 -->
    <el-card class="log-card">
      <template #header>
        <div class="card-header">
          <span>📝 生产日志</span>
          <div class="log-controls">
            <el-button size="small" @click="exportLog">导出日志</el-button>
            <el-button size="small" @click="clearLog">清空日志</el-button>
          </div>
        </div>
      </template>
      <div class="production-log" ref="logContainer">
        <div v-for="log in logs" :key="log.id" class="log-entry">
          <span class="log-time">{{ log.time }}</span>
          <span class="log-message">{{ log.message }}</span>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Search,
  VideoPlay,
  VideoPause,
  Refresh,
  Check,
  Monitor,
  Connection,
  SuccessFilled,
  Warning,
  CircleCloseFilled,
  Loading
} from '@element-plus/icons-vue'
import StatusIndicator from '@/components/StatusIndicator.vue'
import { formatFileSize, formatTime, generateId, debounce } from '@/utils'

// 响应式数据
const detecting = ref(false)
const isBatchBurning = ref(false)
const verifying = ref(false)
const batchFile = ref<File | null>(null)
const logs = ref<any[]>([])
const logContainer = ref<HTMLElement>()

// 设备槽位数据
const totalSlots = 8
const deviceSlots = ref(Array.from({ length: totalSlots }, (_, i) => ({
  id: i + 1,
  status: 'waiting', // waiting, connected, burning, completed, error
  deviceId: null,
  progress: 0
})))

// 批量配置
const batchConfig = ref({
  chipType: 'FR801xHA',
  mode: 'sequential',
  timeout: 30
})

// 统计信息
const statistics = computed(() => [
  {
    key: 'total',
    label: '总设备数',
    value: totalSlots,
    icon: Monitor,
    color: '#909399'
  },
  {
    key: 'connected',
    label: '已连接',
    value: deviceSlots.value.filter(slot => slot.status === 'connected').length,
    icon: Connection,
    color: '#67c23a'
  },
  {
    key: 'completed',
    label: '已完成',
    value: deviceSlots.value.filter(slot => slot.status === 'completed').length,
    icon: SuccessFilled,
    color: '#409eff'
  },
  {
    key: 'failed',
    label: '失败',
    value: deviceSlots.value.filter(slot => slot.status === 'error').length,
    icon: CircleCloseFilled,
    color: '#f56c6c'
  },
  {
    key: 'successRate',
    label: '成功率',
    value: calculateSuccessRate() + '%',
    icon: SuccessFilled,
    color: '#67c23a'
  }
])

// 当前活跃的槽位
const activeSlots = computed(() =>
  deviceSlots.value.filter(slot => ['connected', 'burning', 'completed'].includes(slot.status))
)

// 待烧录队列
const burnQueue = computed(() => {
  const queue = []

  // 正在烧录的设备
  const burningSlots = deviceSlots.value.filter(slot => slot.status === 'burning')
  burningSlots.forEach(slot => {
    queue.push({
      id: `burning-${slot.id}`,
      status: 'burning',
      active: true,
      title: `烧录中: 槽位 ${slot.id}`,
      description: slot.deviceId || '',
      progress: slot.progress
    })
  })

  // 等待烧录的设备
  const waitingSlots = deviceSlots.value.filter(slot => slot.status === 'connected')
  waitingSlots.forEach(slot => {
    queue.push({
      id: `waiting-${slot.id}`,
      status: 'waiting',
      active: false,
      title: `等待: 槽位 ${slot.id}`,
      description: slot.deviceId || ''
    })
  })

  // 已完成的设备
  const completedSlots = deviceSlots.value.filter(slot => slot.status === 'completed')
  if (completedSlots.length > 0) {
    queue.push({
      id: 'completed',
      status: 'completed',
      active: false,
      title: `已完成: ${completedSlots.length} 个设备`,
      description: ''
    })
  }

  return queue
})

// 是否可以开始批量烧录
const canStartBatchBurn = computed(() => {
  return statistics.value.find(s => s.key === 'connected')!.value > 0 &&
         batchFile.value &&
         !isBatchBurning.value
})

// 计算成功率
const calculateSuccessRate = () => {
  const connected = deviceSlots.value.filter(slot => slot.status === 'connected').length +
                   deviceSlots.value.filter(slot => slot.status === 'completed').length +
                   deviceSlots.value.filter(slot => slot.status === 'error').length

  const completed = deviceSlots.value.filter(slot => slot.status === 'completed').length

  return connected > 0 ? Math.round(completed / connected * 100) : 0
}

// 映射槽位状态到状态指示器
const mapSlotStatus = (slotStatus: string) => {
  const statusMap: Record<string, any> = {
    'waiting': 'default',
    'connected': 'success',
    'burning': 'loading',
    'completed': 'success',
    'error': 'error'
  }
  return statusMap[slotStatus] || 'default'
}

// 获取队列图标
const getQueueIcon = (status: string) => {
  const iconMap: Record<string, any> = {
    'burning': Loading,
    'waiting': VideoPlay,
    'completed': SuccessFilled,
    'error': CircleCloseFilled
  }
  return iconMap[status] || VideoPlay
}

// 检测所有设备
const detectAllDevices = async () => {
  detecting.value = true
  addLog('开始检测所有设备槽位...')

  let detectedCount = 0

  // 模拟检测过程
  for (let i = 1; i <= totalSlots; i++) {
    await new Promise(resolve => setTimeout(resolve, 200))

    const isConnected = Math.random() > 0.3 // 70%概率有设备

    if (isConnected) {
      deviceSlots.value[i - 1].status = 'connected'
      deviceSlots.value[i - 1].deviceId = `FR801XHA-202312${String(i).padStart(2, '0')}`
      detectedCount++
      addLog(`槽位 ${i}: 检测到设备 ${deviceSlots.value[i - 1].deviceId}`)
    } else {
      deviceSlots.value[i - 1].status = 'waiting'
      deviceSlots.value[i - 1].deviceId = null
      addLog(`槽位 ${i}: 未检测到设备`)
    }
  }

  addLog(`设备检测完成，共检测到 ${detectedCount} 个设备`)
  detecting.value = false

  if (detectedCount === 0) {
    ElMessage.warning('未检测到任何设备')
  }
}

// 文件选择处理
const handleFileChange = (file: any) => {
  batchFile.value = file.raw
  if (batchFile.value) {
    addLog(`已选择批量固件: ${batchFile.value.name} (${formatFileSize(batchFile.value.size)})`)
  }
}

// 验证固件
const verifyFirmware = async () => {
  if (!batchFile.value) return

  verifying.value = true
  addLog(`验证固件文件: ${batchFile.value.name}`)

  // 模拟验证过程
  await new Promise(resolve => setTimeout(resolve, 1000))

  addLog('固件验证通过，文件格式正确')
  addLog(`固件大小: ${formatFileSize(batchFile.value.size)}`)
  addLog(`预计烧录时间: ${Math.ceil(batchFile.value.size / 1024 / 50)}秒`)

  verifying.value = false
  ElMessage.success('固件验证通过')
}

// 开始批量烧录
const startBatchBurn = async () => {
  if (!batchFile.value || !canStartBatchBurn.value) return

  try {
    await ElMessageBox.confirm(
      `确定要开始批量烧录吗？将烧录 ${statistics.value.find(s => s.key === 'connected')!.value} 个设备。`,
      '确认操作',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }

  isBatchBurning.value = true
  addLog('=== 开始批量烧录 ===')
  addLog(`固件: ${batchFile.value.name}`)
  addLog(`连接设备数: ${statistics.value.find(s => s.key === 'connected')!.value}`)
  addLog(`烧录模式: ${batchConfig.value.mode}`)

  // 开始烧录
  const connectedSlots = deviceSlots.value
    .filter(slot => slot.status === 'connected')
    .map(slot => slot.id)

  startSequentialBurn(connectedSlots)
}

// 顺序烧录
const startSequentialBurn = async (slots: number[]) => {
  for (const slotId of slots) {
    if (!isBatchBurning.value) break

    const slot = deviceSlots.value.find(s => s.id === slotId)!
    addLog(`开始烧录槽位 ${slotId}: ${slot.deviceId}`)

    // 更新状态
    slot.status = 'burning'
    slot.progress = 0

    // 模拟烧录过程
    await simulateBurn(slot)
  }

  completeBatchBurn()
}

// 模拟烧录过程
const simulateBurn = async (slot: any) => {
  const duration = 3000 + Math.random() * 2000 // 3-5秒
  const interval = 100
  const steps = duration / interval
  let currentStep = 0

  return new Promise<void>((resolve) => {
    const timer = setInterval(() => {
      if (!isBatchBurning.value) {
        clearInterval(timer)
        slot.status = 'connected'
        slot.progress = 0
        resolve()
        return
      }

      currentStep++
      slot.progress = Math.round((currentStep / steps) * 100)

      if (currentStep >= steps) {
        clearInterval(timer)

        // 模拟成功率
        const success = Math.random() > 0.1 // 90%成功率
        if (success) {
          slot.status = 'completed'
          addLog(`槽位 ${slot.id}: 烧录成功`)
        } else {
          slot.status = 'error'
          addLog(`槽位 ${slot.id}: 烧录失败`)
        }

        resolve()
      }
    }, interval)
  })
}

// 停止批量烧录
const stopBatchBurn = () => {
  isBatchBurning.value = false
  addLog('用户停止批量烧录')

  // 恢复已连接但未完成的设备状态
  deviceSlots.value.forEach(slot => {
    if (slot.status === 'burning') {
      slot.status = 'connected'
      slot.progress = 0
    }
  })
}

// 完成批量烧录
const completeBatchBurn = () => {
  isBatchBurning.value = false
  const completed = deviceSlots.value.filter(slot => slot.status === 'completed').length
  const failed = deviceSlots.value.filter(slot => slot.status === 'error').length

  addLog('=== 批量烧录完成 ===')
  addLog(`总计: ${completed} 成功, ${failed} 失败`)
  addLog(`成功率: ${calculateSuccessRate()}%`)

  ElMessage.success(`批量烧录完成，成功率: ${calculateSuccessRate()}%`)
}

// 重置统计
const resetStatistics = () => {
  deviceSlots.value.forEach(slot => {
    slot.status = 'waiting'
    slot.deviceId = null
    slot.progress = 0
  })

  addLog('统计数据已重置')
  ElMessage.success('统计数据已重置')
}

// 添加日志
const addLog = (message: string) => {
  const logEntry = {
    id: generateId(),
    time: new Date().toLocaleTimeString('zh-CN'),
    message
  }

  logs.value.push(logEntry)

  // 限制日志数量
  if (logs.value.length > 1000) {
    logs.value = logs.value.slice(-500)
  }

  // 滚动到底部
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight
    }
  })
}

// 导出日志
const exportLog = () => {
  const logContent = logs.value.map(log => `[${log.time}] ${log.message}`).join('\n')
  const blob = new Blob([logContent], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `production_log_${new Date().toISOString().slice(0, 10)}.txt`
  a.click()
  URL.revokeObjectURL(url)

  addLog('生产日志已导出')
  ElMessage.success('日志导出成功')
}

// 清空日志
const clearLog = () => {
  logs.value = []
  addLog('日志已清空')
}

onMounted(() => {
  addLog('批量烧录工具初始化完成')
})
</script>

<style scoped>
.programmer-config-home {
  padding: 0;
}

/* 统计卡片 */
.statistics-row {
  margin-bottom: 20px;
}

.stat-card {
  position: relative;
  overflow: hidden;
}

.stat-card :deep(.el-card__body) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
}

.stat-content {
  flex: 1;
}

.stat-value {
  font-size: 24px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 4px;
}

.stat-label {
  font-size: 12px;
  color: #909399;
}

.stat-icon {
  margin-left: 10px;
}

/* 控制卡片 */
.control-card :deep(.el-card__body) {
  padding: 20px;
}

.control-buttons {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

/* 设备槽位卡片 */
.device-slots-card {
  margin-bottom: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.device-slots-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}

.device-slot {
  border: 2px solid #e4e7ed;
  border-radius: 8px;
  padding: 16px;
  transition: all 0.3s ease;
  background: #fff;
}

.device-slot.slot-connected {
  border-color: #67c23a;
  background: #f0f9ff;
}

.device-slot.slot-burning {
  border-color: #e6a23c;
  background: #fdf6ec;
}

.device-slot.slot-error {
  border-color: #f56c6c;
  background: #fef0f0;
}

.device-slot.slot-completed {
  border-color: #409eff;
  background: #ecf5ff;
}

.slot-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.slot-number {
  font-weight: 600;
  color: #303133;
}

.slot-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.device-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-item {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
}

.info-item .label {
  color: #909399;
}

.info-item .value {
  color: #303133;
  font-weight: 500;
}

.slot-progress {
  margin-top: 8px;
}

/* 配置卡片 */
.config-card {
  margin-bottom: 20px;
}

.file-upload {
  width: 100%;
}

.file-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
  padding: 8px;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 12px;
}

.input-suffix {
  margin-left: 8px;
  color: #909399;
}

/* 队列卡片 */
.queue-card {
  margin-bottom: 20px;
}

.burn-queue {
  max-height: 300px;
  overflow-y: auto;
}

.queue-item {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  padding: 12px;
  margin-bottom: 8px;
  transition: all 0.3s ease;
}

.queue-item.active {
  border-left: 4px solid #67c23a;
  background: #f0f9ff;
}

.queue-content {
  display: flex;
  align-items: center;
  gap: 8px;
}

.queue-icon {
  color: #409eff;
}

.queue-title {
  font-weight: 500;
  color: #303133;
}

.queue-desc {
  font-size: 12px;
  color: #909399;
}

.queue-progress {
  margin-top: 8px;
}

.queue-empty {
  text-align: center;
  color: #909399;
  padding: 20px;
}

/* 日志卡片 */
.log-card :deep(.el-card__body) {
  padding: 0;
}

.log-controls {
  display: flex;
  gap: 8px;
}

.production-log {
  height: 300px;
  overflow-y: auto;
  background: #1e1e1e;
  color: #00ff00;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 12px;
  padding: 16px;
  line-height: 1.5;
}

.log-entry {
  display: block;
  margin-bottom: 2px;
}

.log-time {
  color: #888;
  margin-right: 8px;
}

.log-message {
  color: #00ff00;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .statistics-row :deep(.el-col) {
    margin-bottom: 12px;
  }

  .control-buttons {
    justify-content: center;
  }

  .device-slots-grid {
    grid-template-columns: 1fr;
  }

  .file-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}
</style>