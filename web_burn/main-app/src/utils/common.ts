/**
 * 格式化时间戳
 */
export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString()
}

/**
 * 格式化剩余时间
 */
export function formatTimeRemaining(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}秒`
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.round(seconds % 60)
  return `${minutes}分${remainingSeconds}秒`
}

/**
 * 格式化字节数
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

/**
 * 格式化速度
 */
export function formatSpeed(speed: number): string {
  return formatBytes(speed) + '/s'
}

/**
 * 深拷贝对象
 */
export function deepClone<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj
  }

  if (obj instanceof Date) {
    return new Date(obj.getTime()) as unknown as T
  }

  if (obj instanceof Array) {
    return obj.map(item => deepClone(item)) as unknown as T
  }

  if (typeof obj === 'object') {
    const cloned = {} as T
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        cloned[key] = deepClone(obj[key])
      }
    }
    return cloned
  }

  return obj
}

/**
 * 防抖函数
 */
export function debounce<T extends (...args: any[]) => void>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null

  return function (this: any, ...args: Parameters<T>) {
    if (timeout) {
      clearTimeout(timeout)
    }

    timeout = setTimeout(() => {
      func.apply(this, args)
    }, wait)
  }
}

/**
 * 节流函数
 */
export function throttle<T extends (...args: any[]) => void>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean = false

  return function (this: any, ...args: Parameters<T>) {
    if (!inThrottle) {
      func.apply(this, args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

/**
 * 生成唯一ID
 */
export function generateId(prefix: string = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 检查文件类型是否被允许
 */
export function isFileAllowed(filename: string, allowedExtensions: string[]): boolean {
  const extension = filename.toLowerCase().substring(filename.lastIndexOf('.'))
  return allowedExtensions.some(ext => ext.toLowerCase() === extension)
}

/**
 * 格式化文件大小
 */
export function formatFileSize(bytes: number): string {
  return formatBytes(bytes)
}

/**
 * 下载文件
 */
export function downloadFile(content: string | ArrayBuffer, filename: string, contentType: string = 'text/plain'): void {
  const blob = new Blob([content], { type: contentType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * 从文件读取内容
 */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

/**
 * 从文件读取ArrayBuffer
 */
export function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

/**
 * 检查是否为有效的十六进制字符串
 */
export function isValidHexString(str: string): boolean {
  return /^[0-9A-Fa-f]+$/.test(str)
}

/**
 * 十六进制字符串转换为ArrayBuffer
 */
export function hexStringToArrayBuffer(hex: string): ArrayBuffer {
  if (!isValidHexString(hex)) {
    throw new Error('无效的十六进制字符串')
  }

  // 确保字符串长度为偶数
  if (hex.length % 2 !== 0) {
    hex = '0' + hex
  }

  const buffer = new ArrayBuffer(hex.length / 2)
  const view = new Uint8Array(buffer)

  for (let i = 0; i < hex.length; i += 2) {
    view[i / 2] = parseInt(hex.substr(i, 2), 16)
  }

  return buffer
}

/**
 * ArrayBuffer转换为十六进制字符串
 */
export function arrayBufferToHexString(buffer: ArrayBuffer): string {
  const view = new Uint8Array(buffer)
  return Array.from(view)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

/**
 * 计算CRC32校验和
 */
export function calculateCRC32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF

  for (let i = 0; i < data.length; i++) {
    crc ^= data[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0)
    }
  }

  return (crc ^ 0xFFFFFFFF) >>> 0
}

/**
 * 验证CRC32校验和
 */
export function verifyCRC32(data: Uint8Array, expectedCRC: number): boolean {
  const calculatedCRC = calculateCRC32(data)
  return calculatedCRC === expectedCRC
}

/**
 * 获取当前时间戳
 */
export function getCurrentTimestamp(): number {
  return Date.now()
}

/**
 * 获取格式化的当前日期时间
 */
export function getCurrentDateTime(): string {
  const now = new Date()
  return now.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

/**
 * 检查浏览器是否支持某个Web API
 */
export function isWebAPISupported(api: string): boolean {
  switch (api.toLowerCase()) {
    case 'serial':
      return 'serial' in navigator
    case 'bluetooth':
      return 'bluetooth' in navigator
    case 'webusb':
      return 'usb' in navigator
    case 'webhid':
      return 'hid' in navigator
    default:
      return api in window
  }
}

/**
 * 获取浏览器信息
 */
export function getBrowserInfo(): { name: string; version: string; supportedAPIs: string[] } {
  const userAgent = navigator.userAgent
  let name = 'Unknown'
  let version = 'Unknown'

  if (userAgent.indexOf('Chrome') > -1) {
    name = 'Chrome'
    const match = userAgent.match(/Chrome\/(\d+)/)
    if (match) version = match[1]
  } else if (userAgent.indexOf('Firefox') > -1) {
    name = 'Firefox'
    const match = userAgent.match(/Firefox\/(\d+)/)
    if (match) version = match[1]
  } else if (userAgent.indexOf('Safari') > -1) {
    name = 'Safari'
    const match = userAgent.match(/Version\/(\d+)/)
    if (match) version = match[1]
  } else if (userAgent.indexOf('Edge') > -1) {
    name = 'Edge'
    const match = userAgent.match(/Edge\/(\d+)/)
    if (match) version = match[1]
  }

  const supportedAPIs = ['serial', 'bluetooth'].filter(api => isWebAPISupported(api))

  return { name, version, supportedAPIs }
}

/**
 * 本地存储工具
 */
export const storage = {
  /**
   * 设置本地存储
   */
  set(key: string, value: any): void {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      console.error('保存到本地存储失败:', error)
    }
  },

  /**
   * 获取本地存储
   */
  get<T>(key: string, defaultValue?: T): T | null {
    try {
      const item = localStorage.getItem(key)
      return item ? JSON.parse(item) : defaultValue || null
    } catch (error) {
      console.error('从本地存储读取失败:', error)
      return defaultValue || null
    }
  },

  /**
   * 删除本地存储
   */
  remove(key: string): void {
    try {
      localStorage.removeItem(key)
    } catch (error) {
      console.error('删除本地存储失败:', error)
    }
  },

  /**
   * 清空本地存储
   */
  clear(): void {
    try {
      localStorage.clear()
    } catch (error) {
      console.error('清空本地存储失败:', error)
    }
  }
}

/**
 * 休眠函数
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * 重试机制
 */
export async function retry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> {
  let lastError: Error

  for (let i = 0; i <= maxRetries; i++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error as Error
      if (i < maxRetries) {
        await sleep(delay)
      }
    }
  }

  throw lastError!
}

/**
 * 错误处理包装器
 */
export function safeAsync<T>(
  fn: () => Promise<T>,
  errorHandler?: (error: Error) => void
): Promise<[T | null, Error | null]> {
  return fn()
    .then<[T, null]>((data: T) => [data, null])
    .catch<[null, Error]>((error: Error) => {
      if (errorHandler) {
        errorHandler(error)
      }
      return [null, error]
    })
}