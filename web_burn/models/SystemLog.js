/**
 * 系统日志模型
 * 记录应用程序的系统日志信息
 */

module.exports = (sequelize) => {
  const SystemLog = sequelize.define('SystemLog', {
    id: {
      type: sequelize.DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    log_level: {
      type: sequelize.DataTypes.ENUM('debug', 'info', 'warn', 'error', 'fatal'),
      allowNull: false,
      defaultValue: 'info',
      comment: '日志级别'
    },
    module: {
      type: sequelize.DataTypes.STRING(50),
      allowNull: false,
      comment: '模块名称'
    },
    message: {
      type: sequelize.DataTypes.TEXT,
      allowNull: false,
      comment: '日志消息'
    },
    context: {
      type: sequelize.DataTypes.JSON,
      allowNull: true,
      comment: '上下文信息JSON'
    },
    user_agent: {
      type: sequelize.DataTypes.STRING(255),
      allowNull: true,
      comment: '用户代理'
    },
    ip_address: {
      type: sequelize.DataTypes.STRING(45),
      allowNull: true,
      comment: '客户端IP地址'
    },
    session_id: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: true,
      comment: '会话ID'
    },
    user_id: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: true,
      comment: '用户ID'
    },
    request_id: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: true,
      comment: '请求ID'
    },
    duration_ms: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '操作耗时(毫秒)'
    },
    stack_trace: {
      type: sequelize.DataTypes.TEXT,
      allowNull: true,
      comment: '错误堆栈跟踪'
    },
    created_at: {
      type: sequelize.DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.NOW
    }
  }, {
    tableName: 'system_logs',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['log_level']
      },
      {
        fields: ['module']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['log_level', 'created_at']
      },
      {
        fields: ['module', 'created_at']
      },
      {
        fields: ['session_id']
      },
      {
        fields: ['request_id']
      }
    ]
  });

  // 类方法 - 创建日志记录的便捷方法
  SystemLog.debug = async function(module, message, context = {}, meta = {}) {
    return await this.createLog('debug', module, message, context, meta);
  };

  SystemLog.info = async function(module, message, context = {}, meta = {}) {
    return await this.createLog('info', module, message, context, meta);
  };

  SystemLog.warn = async function(module, message, context = {}, meta = {}) {
    return await this.createLog('warn', module, message, context, meta);
  };

  SystemLog.error = async function(module, message, context = {}, meta = {}) {
    return await this.createLog('error', module, message, context, meta);
  };

  SystemLog.fatal = async function(module, message, context = {}, meta = {}) {
    return await this.createLog('fatal', module, message, context, meta);
  };

  // 通用日志创建方法
  SystemLog.createLog = async function(level, module, message, context = {}, meta = {}) {
    try {
      const logData = {
        log_level: level,
        module,
        message,
        context: Object.keys(context).length > 0 ? context : null,
        user_agent: meta.user_agent,
        ip_address: meta.ip_address,
        session_id: meta.session_id,
        user_id: meta.user_id,
        request_id: meta.request_id,
        duration_ms: meta.duration_ms,
        stack_trace: meta.stack_trace
      };

      return await this.create(logData);
    } catch (error) {
      console.error('[SystemLog] Failed to create log entry:', error.message);
      // 不抛出错误，避免日志记录失败影响主业务流程
    }
  };

  // 查询方法
  SystemLog.getByLevel = async function(level, limit = 100) {
    return await this.findAll({
      where: { log_level: level },
      order: [['created_at', 'DESC']],
      limit
    });
  };

  SystemLog.getByModule = async function(module, limit = 100) {
    return await this.findAll({
      where: { module },
      order: [['created_at', 'DESC']],
      limit
    });
  };

  SystemLog.getByTimeRange = async function(startTime, endTime, limit = 1000) {
    const whereClause = {};

    if (startTime) {
      whereClause.created_at = {
        [sequelize.Op.gte]: startTime
      };
    }

    if (endTime) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [sequelize.Op.lte]: endTime
      };
    }

    return await this.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
      limit
    });
  };

  SystemLog.searchLogs = async function(searchTerm, filters = {}, limit = 100) {
    const whereClause = {
      [sequelize.Op.or]: [
        {
          message: {
            [sequelize.Op.like]: `%${searchTerm}%`
          }
        },
        {
          module: {
            [sequelize.Op.like]: `%${searchTerm}%`
          }
        }
      ]
    };

    // 应用过滤条件
    if (filters.log_level) {
      whereClause.log_level = filters.log_level;
    }

    if (filters.module) {
      whereClause.module = filters.module;
    }

    if (filters.start_time) {
      whereClause.created_at = {
        [sequelize.Op.gte]: filters.start_time
      };
    }

    if (filters.end_time) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [sequelize.Op.lte]: filters.end_time
      };
    }

    return await this.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
      limit
    });
  };

  // 统计方法
  SystemLog.getStats = async function(filters = {}) {
    const whereClause = {};

    if (filters.start_time) {
      whereClause.created_at = {
        [sequelize.Op.gte]: filters.start_time
      };
    }

    if (filters.end_time) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [sequelize.Op.lte]: filters.end_time
      };
    }

    // 总数统计
    const total = await this.count({ where: whereClause });

    // 按级别统计
    const levelStats = await this.findAll({
      attributes: [
        'log_level',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: whereClause,
      group: ['log_level'],
      raw: true
    });

    const stats = {
      total,
      by_level: {}
    };

    levelStats.forEach(stat => {
      stats.by_level[stat.log_level] = parseInt(stat.count);
    });

    // 按模块统计
    const moduleStats = await this.findAll({
      attributes: [
        'module',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: whereClause,
      group: ['module'],
      order: [[sequelize.literal('count'), 'DESC']],
      limit: 10,
      raw: true
    });

    stats.by_module = moduleStats.map(stat => ({
      module: stat.module,
      count: parseInt(stat.count)
    }));

    return stats;
  };

  // 清理方法 - 删除旧的日志记录
  SystemLog.cleanupOldLogs = async function(daysToKeep = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const deletedCount = await this.destroy({
      where: {
        created_at: {
          [sequelize.Op.lt]: cutoffDate
        }
      }
    });

    console.log(`[SystemLog] Cleaned up ${deletedCount} old log entries`);
    return deletedCount;
  };

  // 导出方法
  SystemLog.exportLogs = async function(filters = {}, format = 'json') {
    const logs = await this.searchLogs('', filters, 10000); // 大量导出

    if (format === 'csv') {
      // CSV格式导出
      const csvHeader = 'ID,Level,Module,Message,IP Address,Session ID,User ID,Created At\n';
      const csvRows = logs.map(log =>
        `${log.id},${log.log_level},${log.module},"${log.message}",${log.ip_address},${log.session_id},${log.user_id},${log.created_at}`
      ).join('\n');

      return csvHeader + csvRows;
    }

    // 默认JSON格式
    return logs;
  };

  return SystemLog;
};