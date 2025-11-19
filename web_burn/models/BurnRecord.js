/**
 * 烧录记录模型
 * 记录每次芯片烧录的详细信息
 */

module.exports = (sequelize) => {
  const BurnRecord = sequelize.define('BurnRecord', {
    id: {
      type: sequelize.DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    device_id: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: false,
      comment: '设备ID'
    },
    chip_model: {
      type: sequelize.DataTypes.STRING(50),
      allowNull: false,
      comment: '芯片型号'
    },
    firmware_file_id: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '固件文件ID',
      references: {
        model: 'firmware_files',
        key: 'id'
      }
    },
    firmware_file: {
      type: sequelize.DataTypes.STRING(255),
      allowNull: false,
      comment: '固件文件名'
    },
    firmware_size: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '固件文件大小(bytes)'
    },
    chip_config_id: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '芯片配置ID',
      references: {
        model: 'chip_configs',
        key: 'id'
      }
    },
    burn_status: {
      type: sequelize.DataTypes.ENUM('pending', 'burning', 'success', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
      comment: '烧录状态'
    },
    start_time: {
      type: sequelize.DataTypes.DATE,
      allowNull: true,
      comment: '开始时间'
    },
    end_time: {
      type: sequelize.DataTypes.DATE,
      allowNull: true,
      comment: '结束时间'
    },
    duration_ms: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '烧录耗时(毫秒)'
    },
    error_message: {
      type: sequelize.DataTypes.TEXT,
      allowNull: true,
      comment: '错误信息'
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
    progress: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '烧录进度(0-100)'
    },
    created_at: {
      type: sequelize.DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.NOW
    },
    updated_at: {
      type: sequelize.DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.NOW
    }
  }, {
    tableName: 'burn_records',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['device_id']
      },
      {
        fields: ['chip_model']
      },
      {
        fields: ['burn_status']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['device_id', 'created_at']
      },
      {
        fields: ['burn_status', 'created_at']
      }
    ]
  });

  // 实例方法
  BurnRecord.prototype.startBurn = function() {
    this.burn_status = 'burning';
    this.start_time = new Date();
    this.progress = 0;
    return this.save();
  };

  BurnRecord.prototype.completeBurn = function(success = true, errorMessage = null) {
    this.burn_status = success ? 'success' : 'failed';
    this.end_time = new Date();
    this.progress = success ? 100 : this.progress;

    if (this.start_time) {
      this.duration_ms = this.end_time - this.start_time;
    }

    if (!success && errorMessage) {
      this.error_message = errorMessage;
    }

    return this.save();
  };

  BurnRecord.prototype.updateProgress = function(progress) {
    this.progress = Math.min(100, Math.max(0, progress));
    return this.save();
  };

  // 类方法
  BurnRecord.getStats = async function(filters = {}) {
    const whereClause = {};

    if (filters.chip_model) {
      whereClause.chip_model = filters.chip_model;
    }

    if (filters.start_date) {
      whereClause.created_at = {
        [sequelize.Op.gte]: filters.start_date
      };
    }

    if (filters.end_date) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [sequelize.Op.lte]: filters.end_date
      };
    }

    const total = await this.count({ where: whereClause });
    const success = await this.count({
      where: {
        ...whereClause,
        burn_status: 'success'
      }
    });
    const failed = await this.count({
      where: {
        ...whereClause,
        burn_status: 'failed'
      }
    });
    const pending = await this.count({
      where: {
        ...whereClause,
        burn_status: 'pending'
      }
    });
    const burning = await this.count({
      where: {
        ...whereClause,
        burn_status: 'burning'
      }
    });

    return {
      total,
      success,
      failed,
      pending,
      burning,
      success_rate: total > 0 ? ((success / total) * 100).toFixed(2) : 0
    };
  };

  BurnRecord.getRecentBurns = async function(limit = 10, deviceId = null) {
    const whereClause = {};
    if (deviceId) {
      whereClause.device_id = deviceId;
    }

    return await this.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
      limit,
      include: [
        {
          association: 'firmware',
          attributes: ['id', 'file_name', 'firmware_version']
        },
        {
          association: 'chipConfig',
          attributes: ['id', 'config_name', 'baud_rate']
        }
      ]
    });
  };

  return BurnRecord;
};