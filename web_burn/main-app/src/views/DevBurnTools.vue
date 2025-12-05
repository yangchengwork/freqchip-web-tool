<template>
  <div class="dev-burn-tools">
    <el-card class="page-header">
      <h2>开发烧录工具</h2>
      <p>基于Web Serial API的芯片烧录工具</p>
    </el-card>

    <!-- 语言切换 -->
    <div class="language-switcher">
      <el-switch
        v-model="isEnglish"
        active-text="English"
        inactive-text="中文"
        @change="handleLanguageChange"
      />
    </div>

    <!-- 芯片型号选择 -->
    <el-card class="config-card">
      <template #header>
        <span>芯片配置</span>
      </template>

      <el-form :model="config" label-width="120px">
        <el-form-item label="芯片型号">
          <el-select v-model="config.selectedChipModel" placeholder="请选择芯片型号" @change="handleChipModelChange">
            <el-option
              v-for="chip in chipOptions"
              :key="chip"
              :label="chip"
              :value="chip"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="烧录选项">
          <el-checkbox v-model="config.burnFirmware">烧录固件</el-checkbox>
          <el-checkbox v-model="config.autoRestart">自动重启</el-checkbox>
          <el-checkbox v-model="config.fullErase">
            {{ freqRamcode && freqRamcode.flash_support_chip_erase === 1 ? '整片擦除' : '指定擦除长度' }}
          </el-checkbox>
        </el-form-item>

        <!-- 擦除长度输入 -->
        <el-form-item v-if="freqRamcode && freqRamcode.flash_support_chip_erase === 0 && config.fullErase" label="擦除长度">
          <el-input
            v-model="config.eraseLength"
            placeholder="请输入擦除长度（十进制或0x开头的十六进制）"
          />
        </el-form-item>

        <!-- 烧录地址输入 -->
        <el-form-item v-if="!config.burnFirmware" label="烧录地址">
          <el-input
            v-model="config.burnAddress"
            placeholder="请输入烧录地址（十进制或0x开头的十六进制）"
          />
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 固件文件上传 -->
    <el-card class="firmware-card">
      <template #header>
        <span>固件文件</span>
      </template>

      <el-upload
        :auto-upload="false"
        :show-file-list="true"
        :on-change="handleFileChange"
        :limit="1"
        accept=".bin"
      >
        <el-button type="primary">
          <el-icon><Upload /></el-icon>
          选择固件文件
        </el-button>
        <template #tip>
          <div class="el-upload__tip">
            支持 .bin 格式文件
          </div>
        </template>
      </el-upload>

      <div v-if="selectedFileName" class="file-info">
        <p><strong>已选择文件：</strong>{{ selectedFileName }}</p>
        <p v-if="burnFileData"><strong>文件大小：</strong>{{ formatBytes(burnFileData.length) }}</p>
      </div>
    </el-card>

    <!-- 串口配置 -->
    <el-card class="serial-card">
      <template #header>
        <span>串口配置</span>
      </template>

      <el-form :model="serialConfig" label-width="120px">
        <el-form-item>
          <el-button @click="requestSerialPort" :disabled="!navigator || !('serial' in navigator)">
            <el-icon><Connection /></el-icon>
            申请串口
          </el-button>
          <el-button @click="forgetSerialPort" style="margin-left: 10px;">
            <el-icon><Close /></el-icon>
            忘记串口
          </el-button>
        </el-form-item>

        <el-form-item label="串口选择">
          <el-select v-model="serialConfig.selectedSerialPort" placeholder="请选择串口">
            <el-option
              v-for="port in availablePorts"
              :key="port.id"
              :label="port.name"
              :value="port"
            />
          </el-select>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 烧录控制 -->
    <el-card class="control-card">
      <template #header>
        <span>烧录控制</span>
      </template>

      <el-button
        type="success"
        size="large"
        @click="startProcess"
        :disabled="!canStartBurn"
        :loading="isBurning"
      >
        <el-icon><Promotion /></el-icon>
        {{ buttonText }}
      </el-button>

      <div class="status-display" v-if="burnStatusText">
        <el-alert
          :title="burnStatusText"
          :type="burnStatusType"
          :closable="false"
        />
      </div>
    </el-card>

    <!-- 浏览器兼容性提示 -->
    <el-alert
      v-if="!navigator || !('serial' in navigator)"
      title="浏览器不支持Web Serial API"
      type="warning"
      description="请使用Chrome、Edge或Opera浏览器"
      :closable="false"
      style="margin-top: 20px;"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Upload, Connection, Close, Promotion
} from '@element-plus/icons-vue'

// 状态变量
const isEnglish = ref(false)
const chipOptions = ref<string[]>([])
const availablePorts = ref<any[]>([])
const selectedFileName = ref('')
const burnFileData = ref<Uint8Array | null>(null)
const burnFileCRC32 = ref(0)
const currentPort = ref<any>(null)
const freqRamcode = ref<any>(null)
const burnProcessHead = ref<any>(null)
const currentBurnStep = ref<any>(null)
const burnStatusText = ref('')
const isBurning = ref(false)
let readLoopActive = false
let reader: any = null
let dataBuffer = new Uint8Array(0)
let sendOffset = 0

// 配置数据
const config = ref({
  selectedChipModel: '',
  burnFirmware: true,
  autoRestart: false,
  fullErase: false,
  eraseLength: '',
  burnAddress: ''
})

const serialConfig = ref({
  selectedSerialPort: null as any
})

// 国际化
const t = computed(() => {
  const messages = {
    zh: {
      title: '开发烧录工具',
      description: '基于Web Serial API的芯片烧录工具',
      chipConfig: '芯片配置',
      chipModel: '芯片型号',
      pleaseSelect: '请选择芯片型号',
      burnOptions: '烧录选项',
      burnFirmware: '烧录固件',
      autoRestart: '自动重启',
      fullErase: '整片擦除',
      eraseLength: '指定擦除长度',
      eraseLengthInput: '擦除长度',
      eraseLengthPlaceholder: '请输入擦除长度（十进制或0x开头的十六进制）',
      burnAddress: '烧录地址',
      burnAddressPlaceholder: '请输入烧录地址（十进制或0x开头的十六进制）',
      firmwareFile: '固件文件',
      selectFile: '选择固件文件',
      fileTip: '支持 .bin 格式文件',
      selectedFile: '已选择文件',
      fileSize: '文件大小',
      serialConfig: '串口配置',
      requestPort: '申请串口',
      forgetPort: '忘记串口',
      selectSerial: '串口选择',
      pleaseSelectSerial: '请选择串口',
      burnControl: '烧录控制',
      startBurn: '开始烧录',
      stopBurn: '停止烧录',
      browserNotSupported: '浏览器不支持Web Serial API',
      browserTip: '请使用Chrome、Edge或Opera浏览器'
    },
    en: {
      title: 'Development Burn Tool',
      description: 'Chip burning tool based on Web Serial API',
      chipConfig: 'Chip Configuration',
      chipModel: 'Chip Model',
      pleaseSelect: 'Please select chip model',
      burnOptions: 'Burn Options',
      burnFirmware: 'Burn Firmware',
      autoRestart: 'Auto Restart',
      fullErase: 'Full Erase',
      eraseLength: 'Specify Erase Length',
      eraseLengthInput: 'Erase Length',
      eraseLengthPlaceholder: 'Enter erase length (decimal or 0x-prefixed hexadecimal)',
      burnAddress: 'Burn Address',
      burnAddressPlaceholder: 'Enter burn address (decimal or 0x-prefixed hexadecimal)',
      firmwareFile: 'Firmware File',
      selectFile: 'Select Firmware File',
      fileTip: 'Supports .bin format files',
      selectedFile: 'Selected File',
      fileSize: 'File Size',
      serialConfig: 'Serial Configuration',
      requestPort: 'Request Port',
      forgetPort: 'Forget Port',
      selectSerial: 'Select Serial',
      pleaseSelectSerial: 'Please select serial port',
      burnControl: 'Burn Control',
      startBurn: 'Start Burn',
      stopBurn: 'Stop Burn',
      browserNotSupported: 'Browser does not support Web Serial API',
      browserTip: 'Please use Chrome, Edge or Opera browser'
    }
  }
  return messages[isEnglish.value ? 'en' : 'zh']
})

// 计算属性
const buttonText = computed(() => {
  return currentPort.value ? t.value.stopBurn : t.value.startBurn
})

const canStartBurn = computed(() => {
  return config.value.selectedChipModel &&
         serialConfig.value.selectedSerialPort &&
         (!config.value.burnFirmware || burnFileData.value)
})

const burnStatusType = computed(() => {
  if (burnStatusText.value.includes('成功')) return 'success'
  if (burnStatusText.value.includes('失败') || burnStatusText.value.includes('错误')) return 'error'
  return 'info'
})

// 语言切换
const handleLanguageChange = () => {
  console.log('Language changed to:', isEnglish.value ? 'English' : '中文')
}

// 文件上传处理
const handleFileChange = (file: any) => {
  if (file.raw) {
    selectedFileName.value = file.name
    const fileReader = new FileReader()

    fileReader.onload = (e) => {
      const arrayBuffer = e.target?.result as ArrayBuffer
      burnFileData.value = new Uint8Array(arrayBuffer)
      burnFileCRC32.value = calculateCRC32(burnFileData.value)
      console.log('BIN文件数据:', burnFileData.value, burnFileData.value.length)
      console.log('BIN文件CRC32:', burnFileCRC32.value.toString(16))
    }

    fileReader.readAsArrayBuffer(file.raw)
  }
}

// 请求串口
const requestSerialPort = async () => {
  if (!navigator || !('serial' in navigator)) {
    ElMessage.warning(t.value.browserNotSupported)
    return
  }

  try {
    const port = await navigator.serial.requestPort()
    console.log('申请串口成功:', port)

    const ports = await navigator.serial.getPorts()
    const formattedPorts = ports.map((port, index) => ({
      id: index + 1,
      name: `Serial Port ${index + 1}`,
      port: port
    }))
    availablePorts.value = formattedPorts

    ElMessage.success('串口申请成功')
  } catch (error: any) {
    console.error('申请串口失败:', error)
    ElMessage.error(`申请串口失败: ${error.message}`)
  }
}

// 忘记串口
const forgetSerialPort = async () => {
  try {
    if (!navigator || !('serial' in navigator)) {
      ElMessage.warning(t.value.browserNotSupported)
      return
    }
    const ports = await navigator.serial.getPorts()
    for (const port of ports) {
      await port.close()
      port.forget()
    }
    availablePorts.value = []
    serialConfig.value.selectedSerialPort = null
    ElMessage.success('已忘记所有串口')
  } catch (error: any) {
    console.error('忘记串口失败:', error)
    ElMessage.error(`忘记串口失败: ${error.message}`)
  }
}

// 芯片型号变化处理
const handleChipModelChange = () => {
  console.log('芯片型号已更改:', config.value.selectedChipModel)
  if (!config.value.selectedChipModel) {
    console.warn('未选择芯片型号')
    return
  }

  // TODO: 获取芯片信息
  // 这里应该调用API获取芯片的RAMCODE信息
  ElMessage.info(`已选择芯片: ${config.value.selectedChipModel}`)
}

// 开始烧录
const startProcess = async () => {
  if (!navigator || !('serial' in navigator)) {
    ElMessage.warning(t.value.browserNotSupported)
    return
  }

  const port = serialConfig.value.selectedSerialPort?.port
  if (!port) {
    ElMessage.error('请选择串口')
    return
  }

  // 如果当前有打开的串口，先关闭它
  if (currentPort.value) {
    try {
      await currentPort.value.close()
      currentPort.value = null
      isBurning.value = false
      currentBurnStep.value = null
      burnStatusText.value = ''
      console.log('串口已关闭')
      return
    } catch (error: any) {
      console.error('串口关闭失败：', error)
    }
  }

  // 打开新选择的串口
  try {
    await port.open({ baudRate: 115200 })
    console.log('串口已打开')
    currentPort.value = port
    isBurning.value = true
    burnStatusText.value = '开始烧录...'

    // TODO: 实现实际的烧录逻辑
    // 这里应该调用烧录流程

    ElMessage.success('串口已打开，准备开始烧录')
  } catch (error: any) {
    console.error('串口打开失败：', error)
    ElMessage.error(`串口打开失败: ${error.message}`)
  }
}

// CRC32计算
function calculateCRC32(data: Uint8Array): number {
  const crcTable = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
    }
    crcTable[i] = c
  }

  let crc = 0xFFFFFFFF
  for (let i = 0; i < data.length; i++) {
    const tableIndex = (crc ^ data[i]) & 0xFF
    crc = crcTable[tableIndex] ^ (crc >>> 8)
  }

  return (crc ^ 0xFFFFFFFF) >>> 0
}

// 格式化字节大小
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 组件挂载
onMounted(() => {
  // 检查浏览器是否支持WebSerial API
  if (!navigator || !('serial' in navigator)) {
    ElMessage.warning(t.value.browserNotSupported)
  } else {
    console.log('WebSerial API 支持')
    // TODO: 获取芯片列表
    chipOptions.value = ['FR8016H', 'FR8018H', 'FR5018'] // 示例芯片列表
  }
})

// 组件卸载
onUnmounted(async () => {
  if (currentPort.value) {
    console.log('页面退出前关闭串口')
    try {
      if (currentPort.value.readable) {
        await currentPort.value.readable.cancel()
      }
      await currentPort.value.close()
      currentPort.value = null
      console.log('串口已关闭')
    } catch (error) {
      console.error('关闭串口时出错:', error)
    }
  }
})
</script>

<style scoped>
.dev-burn-tools {
  max-width: 1000px;
  margin: 0 auto;
  padding: 20px;
}

.language-switcher {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 20px;
}

.page-header,
.config-card,
.firmware-card,
.serial-card,
.control-card {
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

.file-info {
  margin-top: 15px;
  padding: 10px;
  background-color: #f5f7fa;
  border-radius: 4px;
}

.file-info p {
  margin: 5px 0;
  color: #606266;
}

.status-display {
  margin-top: 20px;
}
</style>