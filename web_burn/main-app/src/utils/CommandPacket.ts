/**
 * 命令行组包工具类
 * 用于抽象串口命令的封装和发送
 */

// 添加枚举转换的对象
export const UPDATE_PARAM_OPCODE = {
  UP_OPCODE_GET_TYPE: 0,         // 0
  UP_OPCODE_SEND_TYPE: 1,        // 1
  UP_OPCODE_WRITE: 2,            // 2
  UP_OPCODE_WRITE_ACK: 3,        // 3
  UP_OPCODE_WRITE_RAM: 4,        // 4
  UP_OPCODE_WRITE_RAM_ACK: 5,    // 5
  UP_OPCODE_READ_ENABLE: 6,      // 6
  UP_OPCODE_READ_ENABLE_ACK: 7,  // 7
  UP_OPCODE_READ: 8,             // 8
  UP_OPCODE_READ_ACK: 9,         // 9
  UP_OPCODE_READ_RAM: 10,        // a
  UP_OPCODE_READ_RAM_ACK: 11,    // b
  UP_OPCODE_BLOCK_ERASE: 12,     // c
  UP_OPCODE_BLOCK_ERASE_ACK: 13, // d
  UP_OPCODE_CHIP_ERASE: 14,      // e
  UP_OPCODE_CHIP_ERASE_ACK: 15,  // f
  UP_OPCODE_DISCONNECT: 16,      // 10
  UP_OPCODE_DISCONNECT_ACK: 17,  // 11
  UP_OPCODE_CHANGE_BANDRATE: 18, // 12
  UP_OPCODE_CHANGE_BANDRATE_ACK: 19, // 13
  UP_OPCODE_ERROR: 20,           // 14
  UP_OPCODE_EXECUTE_CODE: 21,    // 15
  UP_OPCODE_BOOT_RAM: 22,        // 16
  UP_OPCODE_EXECUTE_CODE_END: 23, // 17
  UP_OPCODE_BOOT_RAM_ACK: 24,    // 18
  UP_OPCODE_CALC_CRC32: 25,      // 19
  UP_OPCODE_CALC_CRC32_ACK: 26,  // 1a
  UP_OPCODE_CALC_CRC32_M3: 33,   // 21
  UP_OPCODE_CALC_CRC32_M3_ACK: 34, // 22
  UP_OPCODE_MAX: 35
};


class CommandPacket {

  /**
   * 创建带有命令、地址和数据的内部函数数据包
   * @param {number} cmd - 命令字节 (uint8)
   * @param {number} addr - 地址 (uint32)
   * @param {Uint8Array} data - 数据数组
   * @returns {Uint8Array}
   */
  static createCommandPacket(cmd: number, addr: number, data: Uint8Array): Uint8Array {
    // 创建数据包: cmd(1字节) + addr(4字节) + data.length(2字节) + data
    let packetLength = 1 + 4 + 2;

    // 只有当命令不是读RAM或读FLASH，且数据长度大于0时才增加数据长度
    if ((cmd !== UPDATE_PARAM_OPCODE.UP_OPCODE_READ_RAM) &&
        (cmd !== UPDATE_PARAM_OPCODE.UP_OPCODE_READ) &&
        data.length > 0) {
      packetLength += data.length;
    }

    const packet = new Uint8Array(packetLength);

    // 设置命令字节
    packet[0] = cmd;

    // 设置地址 (little endian)
    packet[1] = addr & 0xFF;
    packet[2] = (addr >> 8) & 0xFF;
    packet[3] = (addr >> 16) & 0xFF;
    packet[4] = (addr >> 24) & 0xFF;

    // 设置数据长度 (little endian)
    packet[5] = data.length & 0xFF;
    packet[6] = (data.length >> 8) & 0xFF;

    // 只有当数据长度大于0且命令不是读RAM或读FLASH时才拷贝数据
    if (data.length > 0 &&
        cmd !== UPDATE_PARAM_OPCODE.UP_OPCODE_READ_RAM &&
        cmd !== UPDATE_PARAM_OPCODE.UP_OPCODE_READ) {
      packet.set(data, 7);
    }

    return packet;
  }

  /**
   * 创建握手数据包
   * @param {string} handshakeStr - 握手字符串
   * @returns {Uint8Array}
   */
  static createHandshakePacket(handshakeStr: string): Uint8Array {
    const data = new Uint8Array(handshakeStr.length);
    for (let i = 0; i < handshakeStr.length; i++) {
      data[i] = handshakeStr.charCodeAt(i);
    }
    return data;
  }

  /**
   * 创建读取存储状态命令包
   * @returns {Uint8Array}
   */
  static createReadStorageStatusPacket(): Uint8Array {
    // 使用createCommandPacket创建读取存储状态包
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_GET_TYPE,
      0,
      new Uint8Array(0)
    );
  }

  /**
   * 创建修改串口波特率的命令包
   * @param {number} baudrate_index - 波特率对应索引
   */
  static createChangeBaudrateCommand(baudrate_index: number): Uint8Array {
    // 使用createCommandPacket创建修改波特率包
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_CHANGE_BANDRATE,
      baudrate_index & 0xFF,
      new Uint8Array(0)
    );
  }

  /**
   * 创建发送RamCode数据包
   * @param {Uint8Array} ramCodeBytes - RamCode字节数组
   * @param {number} downloadAddress - 下载地址 (uint32)
   * @returns {Uint8Array}
   */
  static createSendRamCodePacket(ramCodeBytes: Uint8Array, downloadAddress = 0): Uint8Array {
    // 使用createCommandPacket创建发送RamCode包
    // 使用UP_OPCODE_WRITE_RAM命令，地址为downloadAddress
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_WRITE_RAM,
      downloadAddress,
      ramCodeBytes
    );
  }

  /**
   * 创建执行代码命令包
   * @param {number} executeAddress - 执行地址 (uint32)
   * @returns {Uint8Array}
   */
  static createExecuteCodePacket(executeAddress: number): Uint8Array {
    // 使用createCommandPacket创建执行代码包
    // 使用UP_OPCODE_EXECUTE_CODE命令，地址为executeAddress
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_EXECUTE_CODE,
      executeAddress,
      new Uint8Array(0)
    );
  }

  static createWriteFlashPacket(data: Uint8Array, downloadAddress = 0): Uint8Array {
    // 使用createCommandPacket创建写入FLASH数据包
    // 使用UP_OPCODE_WRITE命令，地址为0
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_WRITE,
      downloadAddress,
      data
    );
  }


  /**
   * 创建擦除块命令
   * @param {number} blockAddress - 要擦除的块的地址
   * @returns {Object} 返回一个擦除块命令包
   */
  static createEraseBlockCommand(blockAddress: number): Uint8Array {
    // 使用createCommandPacket创建擦除块命令包
    // 使用UP_OPCODE_BLOCK_ERASE命令，地址为blockAddress
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_BLOCK_ERASE,  // 指定操作码为块擦除命令
      blockAddress,  // 传入要擦除的块地址
      new Uint8Array(0)  // 创建一个空的Uint8Array作为数据部分
    );
  }

  /**
   * 创建整片擦除命令
   * @returns {Uint8Array} 返回一个整片擦除命令包
   */
  static createChipEraseCommand(): Uint8Array {
    // 使用createCommandPacket创建整片擦除命令包
    // 使用UP_OPCODE_CHIP_ERASE命令，地址为0，无数据
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_CHIP_ERASE,
      0,
      new Uint8Array(0)
    );
  }

  /**
   * 创建写RAM命令包
   * @param {Uint8Array} data - 要写入的数据
   * @param {number} address - 写入地址 (uint32)
   * @returns {Uint8Array}
   */
  static createWriteRamPacket(data: Uint8Array, address: number): Uint8Array {
    // 使用createCommandPacket创建写RAM包
    // 使用UP_OPCODE_WRITE_RAM命令，地址为address
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_WRITE_RAM,
      address,
      data
    );
  }

  /**
   * 创建读RAM命令包
   * @param {number} address - 读取地址 (uint32)
   * @param {number} length - 读取长度 (uint32)
   * @returns {Uint8Array}
   */
  static createReadRamPacket(address: number, length: number): Uint8Array {
    // 创建一个包含长度信息的Uint8Array作为数据部分
    const data = new Uint8Array(4);
    data[0] = length & 0xFF;
    data[1] = (length >> 8) & 0xFF;
    data[2] = (length >> 16) & 0xFF;
    data[3] = (length >> 24) & 0xFF;

    // 使用createCommandPacket创建读取RAM包
    // 使用UP_OPCODE_READ_RAM命令，地址为address
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_READ_RAM,
      address,
      data
    );
  }

  /**
   * 创建读取内存数据包
   * @param {number} startAddr - 起始地址 (uint32)
   * @param {number} length - 读取长度 (uint32)
   * @returns {Uint8Array}
   */
  static createReadMemoryPacket(startAddr: number, length: number): Uint8Array {
    // 创建一个包含长度信息的Uint8Array作为数据部分
    const data = new Uint8Array(4);
    data[0] = length & 0xFF;
    data[1] = (length >> 8) & 0xFF;
    data[2] = (length >> 16) & 0xFF;
    data[3] = (length >> 24) & 0xFF;

    // 使用createCommandPacket创建读取内存包
    // 使用UP_OPCODE_READ_RAM命令，地址为startAddr
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_READ_RAM,
      startAddr,
      data
    );
  }

  /**
   * 创建计算M3的CRC32命令包
   * @param {number} startAddr - 起始地址 (uint32)
   * @param {number} length - 计算长度 (uint32)
   * @returns {Uint8Array}
   */
  static createCalcCRC32M3Packet(startAddr: number, length: number): Uint8Array {
    // 创建一个包含长度信息的Uint8Array作为数据部分，总共8字节
    const data = new Uint8Array(8);
    // 前4字节为长度
    data[0] = length & 0xFF;
    data[1] = (length >> 8) & 0xFF;
    data[2] = (length >> 16) & 0xFF;
    data[3] = (length >> 24) & 0xFF;
    // 后4字节为0
    data[4] = 0;
    data[5] = 0;
    data[6] = 0;
    data[7] = 0;

    // 使用createCommandPacket创建计算CRC32包
    // 使用UP_OPCODE_CALC_CRC32_M3命令，地址为startAddr
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_CALC_CRC32_M3,
      startAddr,
      data
    );
  }

  /**
   * 创建断开连接命令包
   * @param {number} mode - 断开连接模式 (1: 正常结束, 2: 从RAM启动BOOT, 3: 进行重启)
   * @returns {Uint8Array}
   */
  static createDisconnectPacket(mode = 3): Uint8Array {
    // 使用createCommandPacket创建断开连接包
    // 使用UP_OPCODE_DISCONNECT命令，地址为mode参数，无数据
    return this.createCommandPacket(
      UPDATE_PARAM_OPCODE.UP_OPCODE_DISCONNECT,
      mode,
      new Uint8Array(0)
    );
  }
}

export default CommandPacket;