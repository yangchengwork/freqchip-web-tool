import { useBluetoothStore } from '@/stores/bluetooth'

export class BluetoothManager {
  private store = useBluetoothStore()
  private device: BluetoothDevice | null = null
  private server: BluetoothRemoteGATTServer | null = null
  private service: BluetoothRemoteGATTService | null = null
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null

  /**
   * 检查Web Bluetooth API是否受支持
   */
  isSupported(): boolean {
    return 'bluetooth' in navigator
  }

  /**
   * 扫描蓝牙设备
   */
  async scanDevices(options?: RequestDeviceOptions): Promise<BluetoothDevice[]> {
    if (!this.isSupported()) {
      throw new Error('您的浏览器不支持Web Bluetooth API')
    }

    try {
      this.store.setScanning(true)
      this.store.addLog('info', '开始扫描蓝牙设备...')

      const defaultOptions: RequestDeviceOptions = {
        acceptAllDevices: true,
        optionalServices: [this.store.bluetoothSettings.serviceUuid]
      }

      const device = await navigator.bluetooth.requestDevice({
        ...defaultOptions,
        ...options
      })

      this.store.addScannedDevice(device)
      this.store.addLog('success', `发现设备: ${device.name || '未知设备'}`)

      return this.store.scannedDevices
    } catch (error: any) {
      this.store.addLog('error', `扫描设备失败: ${error.message}`)
      throw error
    } finally {
      this.store.setScanning(false)
    }
  }

  /**
   * 连接到蓝牙设备
   */
  async connectToDevice(device: BluetoothDevice): Promise<void> {
    if (!this.isSupported()) {
      throw new Error('您的浏览器不支持Web Bluetooth API')
    }

    try {
      this.store.setConnectionStatus('connecting')
      this.store.addLog('info', `正在连接到设备: ${device.name || '未知设备'}`)

      this.device = device
      this.server = await device.gatt.connect()

      // 监听设备断开事件
      device.addEventListener('gattserverdisconnected', () => {
        this.onDeviceDisconnected()
      })

      // 获取服务
      this.service = await this.server.getPrimaryService(this.store.bluetoothSettings.serviceUuid)

      // 获取特征值
      this.characteristic = await this.service.getCharacteristic(this.store.bluetoothSettings.characteristicUuid)

      this.store.setDeviceInfo({
        device,
        name: device.name || '未知设备',
        id: device.id,
        connected: true
      })

      this.store.setConnectionStatus('connected')
      this.store.addLog('success', `设备连接成功: ${device.name || '未知设备'}`)

    } catch (error: any) {
      this.store.setConnectionStatus('disconnected')
      this.store.addLog('error', `连接设备失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 断开设备连接
   */
  async disconnect(): Promise<void> {
    try {
      if (this.device && this.device.gatt.connected) {
        this.device.gatt.disconnect()
      }

      this.cleanup()
      this.store.disconnect()
    } catch (error: any) {
      this.store.addLog('error', `断开连接失败: ${error.message}`)
    }
  }

  /**
   * 发送数据到设备
   */
  async sendData(data: ArrayBuffer | Uint8Array): Promise<void> {
    if (!this.characteristic) {
      throw new Error('设备未连接或特征值不可用')
    }

    try {
      await this.characteristic.writeValue(data)

      if (this.store.bluetoothSettings.verboseLogging) {
        this.store.addLog('info', `发送数据: ${data.byteLength} 字节`)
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
    if (!this.characteristic) {
      throw new Error('设备未连接或特征值不可用')
    }

    try {
      this.store.setUpgrading(true)
      this.store.setBytesSent(0)

      const data = new Uint8Array(file)
      const packetSize = this.store.bluetoothSettings.packetSize
      const sendDelay = this.store.bluetoothSettings.sendDelay

      this.store.addLog('info', `开始发送文件，总大小: ${data.length} 字节，包大小: ${packetSize} 字节`)

      for (let i = 0; i < data.length; i += packetSize) {
        if (!this.store.isUpgrading) {
          throw new Error('传输被用户中断')
        }

        const packet = data.slice(i, i + packetSize)
        await this.sendData(packet.buffer)

        // 更新进度
        this.store.updateUpgradeProgress(i + packet.length, data.length)

        if (onProgress) {
          onProgress(this.store.upgradeProgress)
        }

        // 发送延迟
        if (sendDelay > 0 && i + packetSize < data.length) {
          await this.delay(sendDelay)
        }
      }

      this.store.addLog('success', '文件发送完成!')

    } catch (error: any) {
      this.store.addLog('error', `发送文件失败: ${error.message}`)
      throw error
    } finally {
      this.store.setUpgrading(false)
    }
  }

  /**
   * 读取设备数据
   */
  async readData(): Promise<DataView> {
    if (!this.characteristic) {
      throw new Error('设备未连接或特征值不可用')
    }

    try {
      const value = await this.characteristic.readValue()

      if (this.store.bluetoothSettings.verboseLogging) {
        this.store.addLog('info', `接收数据: ${value.byteLength} 字节`)
      }

      return value
    } catch (error: any) {
      this.store.addLog('error', `读取数据失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 订阅数据通知
   */
  async startNotifications(callback: (event: Event) => void): Promise<void> {
    if (!this.characteristic) {
      throw new Error('设备未连接或特征值不可用')
    }

    try {
      await this.characteristic.startNotifications()
      this.characteristic.addEventListener('characteristicvaluechanged', callback)
      this.store.addLog('info', '已启用数据通知')
    } catch (error: any) {
      this.store.addLog('error', `启用通知失败: ${error.message}`)
      throw error
    }
  }

  /**
   * 停止数据通知
   */
  async stopNotifications(): Promise<void> {
    if (!this.characteristic) {
      return
    }

    try {
      await this.characteristic.stopNotifications()
      this.characteristic.removeEventListener('characteristicvaluechanged', this.onCharacteristicValueChanged)
      this.store.addLog('info', '已停止数据通知')
    } catch (error: any) {
      this.store.addLog('error', `停止通知失败: ${error.message}`)
    }
  }

  /**
   * 获取设备信号强度 (RSSI)
   */
  async getRSSI(): Promise<number | null> {
    // Web Bluetooth API 目前不直接支持RSSI读取
    // 这里返回null，实际实现可能需要设备特定的特征值
    return null
  }

  /**
   * 设备断开事件处理
   */
  private onDeviceDisconnected(): void {
    this.cleanup()
    this.store.disconnect()
  }

  /**
   * 特征值变化事件处理
   */
  private onCharacteristicValueChanged = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic
    const value = target.value

    if (value) {
      // 处理接收到的数据
      const data = new Uint8Array(value.buffer)
      this.store.addLog('info', `接收数据: ${Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(' ')}`)
    }
  }

  /**
   * 清理资源
   */
  private cleanup(): void {
    this.device = null
    this.server = null
    this.service = null
    this.characteristic = null
  }

  /**
   * 延迟函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * 获取当前连接的设备信息
   */
  getDeviceInfo(): BluetoothDevice | null {
    return this.device
  }

  /**
   * 检查设备是否已连接
   */
  isConnected(): boolean {
    return this.device?.gatt?.connected || false
  }
}

// 导出单例实例
export const bluetoothManager = new BluetoothManager()