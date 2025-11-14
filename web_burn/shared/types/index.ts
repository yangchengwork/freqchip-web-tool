// 服务器状态接口
export interface ServerStatus {
  status: 'ok' | 'error'
  message: string
  timestamp: string
}

// 芯片信息接口
export interface ChipInfo {
  id: string
  name: string
  type: string
  version: string
  description?: string
}

// 烧录配置接口
export interface BurnConfig {
  chipId: string
  baudRate: number
  dataBits: 5 | 6 | 7 | 8
  stopBits: 1 | 1.5 | 2
  parity: 'none' | 'even' | 'odd' | 'mark' | 'space'
  flowControl: 'none' | 'hardware' | 'software'
  timeout: number
  retries: number
}

// 烧录任务接口
export interface BurnTask {
  id: string
  name: string
  chipInfo: ChipInfo
  config: BurnConfig
  firmwareFile?: File
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  progress: number
  startTime?: Date
  endTime?: Date
  logs: LogEntry[]
  error?: string
}

// 日志条目接口
export interface LogEntry {
  id: string
  timestamp: Date
  level: 'debug' | 'info' | 'warn' | 'error'
  message: string
  data?: any
}

// 串口设备接口
export interface SerialPort {
  id: string
  name: string
  vendorId?: string
  productId?: string
  connected: boolean
}

// 蓝牙设备接口
export interface BluetoothDevice {
  id: string
  name: string
  address?: string
  rssi?: number
  connected: boolean
  paired: boolean
}

// 烧录器配置接口
export interface ProgrammerConfig {
  id: string
  name: string
  type: string
  version: string
  serialNumber?: string
  capabilities: string[]
  settings: Record<string, any>
  createdAt: Date
  updatedAt: Date
}

// 用户配置接口
export interface UserSettings {
  language: 'zh-CN' | 'en-US'
  theme: 'light' | 'dark'
  autoSave: boolean
  showAdvancedOptions: boolean
  defaultConfigs: {
    burn?: BurnConfig
    programmer?: string
  }
}

// API响应接口
export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

// 分页响应接口
export interface PaginatedResponse<T = any> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

// 文件上传响应接口
export interface UploadResponse {
  id: string
  name: string
  size: number
  type: string
  url: string
  uploadedAt: Date
}