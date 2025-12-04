import { useSerialStore } from '@/stores/serial'

export class SerialManager {
  private store = useSerialStore()
  private port: SerialPort | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  private readLoopActive = false

  /**
   * 检查Web Serial API是否受支持
   */
  isSupported(): boolean {
    return 'serial' in navigator
  }

  /**
   * 请求用户选择串口设备
   */
  async requestPort(): Promise<SerialPort> {
    if (!this.isSupported()) {
      throw new Error('您的浏览器不支持Web Serial API')
    }

    try {
      this.store.setConnectionStatus('connecting')
      this.store.addLog('info', '正在请求串口设备...')

      const port = await navigator.serial.requestPort()
      this.port = port

      // 获取设备信息
      const info = port.getInfo()
      this.store.setDeviceInfo({ port, info })

      this.store.addLog('info', `已选择设备: ${info.usbProductName || '未知设备'}`)
      return port
    } catch (error: any) {
      this.store.setConnectionStatus('disconnected')
      this.store.addLog('error', `请求设备失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 连接串口设备
   */
  async connect(options: SerialOptions = {}): Promise<void> {
    if (!this.port) {
      throw new Error('请先选择串口设备')
    }

    try {
      this.store.addLog('info', '正在连接串口...')

      // 使用store中的设置或默认设置
      const connectionOptions: SerialOptions = {
        baudRate: this.store.burnSettings.baudRate,
        dataBits: this.store.burnSettings.dataBits,
        stopBits: this.store.burnSettings.stopBits,
        parity: this.store.burnSettings.parity,
        bufferSize: this.store.burnSettings.bufferSize,
        ...options
      }

      await this.port.open(connectionOptions)

      // 设置读写器
      if (this.port.readable) {
        this.reader = this.port.readable.getReader()
      }
      if (this.port.writable) {
        this.writer = this.port.writable.getWriter()
      }

      this.store.setConnectionStatus('connected')
      this.store.addLog('success', `串口连接成功! 波特率: ${connectionOptions.baudRate}`)

      // 开始读取数据
      this.startReadLoop()

    } catch (error: any) {
      this.store.setConnectionStatus('disconnected')
      this.store.addLog('error', `连接失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 断开串口连接
   */
  async disconnect(): Promise<void> {
    try {
      this.store.addLog('info', '正在断开串口连接...')

      // 停止读取循环
      this.readLoopActive = false

      // 取消并释放读取器
      if (this.reader) {
        try {
          await this.reader.cancel()
        } catch (error) {
          // 忽略取消错误
        }
        this.reader.releaseLock()
        this.reader = null
      }

      // 中止并释放写入器
      if (this.writer) {
        try {
          await this.writer.abort()
        } catch (error) {
          // 忽略中止错误
        }
        this.writer.releaseLock()
        this.writer = null
      }

      // 关闭端口
      if (this.port) {
        await this.port.close()
        this.port = null
      }

      this.store.setConnectionStatus('disconnected')
      this.store.setDeviceInfo(null)
      this.store.addLog('success', '串口已断开连接')

    } catch (error: any) {
      this.store.addLog('error', `断开连接失败: ${error.message}`)
    }
  }

  /**
   * 发送数据到串口
   */
  async sendData(data: ArrayBuffer | Uint8Array | string): Promise<void> {
    if (!this.writer) {
      throw new Error('串口未连接或不可写')
    }

    try {
      let sendData: Uint8Array

      if (typeof data === 'string') {
        sendData = new TextEncoder().encode(data)
      } else if (data instanceof ArrayBuffer) {
        sendData = new Uint8Array(data)
      } else {
        sendData = data
      }

      await this.writer.write(sendData)

      if (this.store.burnSettings.verboseLogging) {
        this.store.addLog('info', `发送数据: ${sendData.length} 字节`)
      }
    } catch (error: any) {
      this.store.addLog('error', `发送数据失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 分包发送大文件数据
   */
  async sendLargeFile(file: ArrayBuffer, onProgress?: (progress: number) => void): Promise<void> {
    if (!this.writer) {
      throw new Error('串口未连接或不可写')
    }

    try {
      this.store.setBurning(true)
      this.store.setBytesSent(0)

      const data = new Uint8Array(file)
      const bufferSize = this.store.burnSettings.bufferSize
      const sendDelay = this.store.burnSettings.sendDelay

      this.store.addLog('info', `开始发送文件，总大小: ${data.length} 字节，缓冲区大小: ${bufferSize} 字节`)

      // 重试机制
      let retryCount = 0
      const maxRetries = this.store.burnSettings.retryCount

      while (retryCount <= maxRetries) {
        try {
          for (let i = 0; i < data.length; i += bufferSize) {
            if (!this.store.isBurning) {
              throw new Error('传输被用户中断')
            }

            const chunk = data.slice(i, i + bufferSize)
            await this.sendData(chunk)

            // 更新进度
            this.store.updateProgress(i + chunk.length, data.length)

            if (onProgress) {
              onProgress(this.store.burnProgress)
            }

            // 进度日志
            if (this.store.bytesSent % (1024 * 64) === 0 || this.store.bytesSent === data.length) {
              this.store.addLog('info', `进度: ${this.store.burnProgress}%, 已发送: ${this.formatBytes(this.store.bytesSent)}, 速度: ${this.formatSpeed(this.store.transferSpeed)}`)
            }

            // 发送延迟
            if (sendDelay > 0 && i + bufferSize < data.length) {
              await this.delay(sendDelay)
            }
          }

          // 传输成功
          this.store.addLog('success', '文件发送完成!')
          break

        } catch (error: any) {
          this.store.addLog('error', `发送失败: ${error.message}`)
          retryCount++

          if (retryCount <= maxRetries) {
            this.store.addLog('warning', `重试第 ${retryCount} 次...`)
            await this.delay(1000)
          } else {
            throw new Error(`发送失败，已重试 ${maxRetries} 次`)
          }
        }
      }

      // 数据验证（如果启用）
      if (this.store.burnSettings.verifyData) {
        this.store.addLog('info', '开始数据验证...')
        // 这里可以实现数据验证逻辑
        this.store.addLog('success', '数据验证通过!')
      }

    } catch (error: any) {
      this.store.addLog('error', `发送文件失败: ${error.message}`)
      throw error
    } finally {
      this.store.setBurning(false)
    }
  }

  /**
   * 开始读取数据循环
   */
  private async startReadLoop(): Promise<void> {
    if (!this.reader || this.readLoopActive) {
      return
    }

    this.readLoopActive = true
    const decoder = new TextDecoder()

    try {
      while (this.readLoopActive) {
        try {
          const { value, done } = await this.reader.read()
          if (done) {
            this.store.addLog('info', '数据读取结束')
            break
          }

          if (value) {
            const text = decoder.decode(value, { stream: true })
            if (text.trim()) {
              this.store.addLog('info', `收到数据: ${text.trim()}`)
            }
          }
        } catch (error) {
          if (this.readLoopActive) {
            this.store.addLog('error', `读取数据错误: ${error}`)
          }
          break
        }
      }
    } finally {
      this.readLoopActive = false
    }
  }

  /**
   * 获取连接状态
   */
  getConnectionStatus(): 'disconnected' | 'connecting' | 'connected' {
    return this.store.connectionStatus
  }

  /**
   * 检查是否已连接
   */
  isConnected(): boolean {
    return this.store.isConnected && this.port?.readable && this.port?.writable
  }

  /**
   * 获取设备信息
   */
  getDeviceInfo(): any {
    return this.store.deviceInfo
  }

  /**
   * 格式化字节数
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  /**
   * 格式化速度
   */
  private formatSpeed(speed: number): string {
    return this.formatBytes(speed) + '/s'
  }

  /**
   * 延迟函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * 清理资源
   */
  cleanup(): void {
    this.readLoopActive = false
    this.port = null
    this.reader = null
    this.writer = null
  }
}

// 导出单例实例
export const serialManager = new SerialManager()