/**
 * 固件文件模型
 * 管理固件文件的元数据和存储信息
 */

module.exports = (sequelize) => {
  const FirmwareFile = sequelize.define('FirmwareFile', {
    id: {
      type: sequelize.DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    file_name: {
      type: sequelize.DataTypes.STRING(255),
      allowNull: false,
      comment: '文件名'
    },
    original_name: {
      type: sequelize.DataTypes.STRING(255),
      allowNull: false,
      comment: '原始文件名'
    },
    file_path: {
      type: sequelize.DataTypes.STRING(500),
      allowNull: false,
      comment: '文件路径'
    },
    file_size: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '文件大小(bytes)'
    },
    file_hash: {
      type: sequelize.DataTypes.STRING(64),
      allowNull: true,
      unique: true,
      comment: '文件SHA256哈希'
    },
    chip_model: {
      type: sequelize.DataTypes.STRING(50),
      allowNull: false,
      comment: '适用芯片型号'
    },
    firmware_version: {
      type: sequelize.DataTypes.STRING(50),
      allowNull: true,
      comment: '固件版本'
    },
    description: {
      type: sequelize.DataTypes.TEXT,
      allowNull: true,
      comment: '文件描述'
    },
    upload_status: {
      type: sequelize.DataTypes.ENUM('uploading', 'completed', 'failed'),
      allowNull: false,
      defaultValue: 'uploading',
      comment: '上传状态'
    },
    is_active: {
      type: sequelize.DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: '是否启用'
    },
    download_count: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '下载次数'
    },
    uploaded_by: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: true,
      comment: '上传者'
    },
    metadata: {
      type: sequelize.DataTypes.JSON,
      allowNull: true,
      comment: '文件元数据JSON'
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
    tableName: 'firmware_files',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['file_hash'],
        unique: true
      },
      {
        fields: ['chip_model']
      },
      {
        fields: ['firmware_version']
      },
      {
        fields: ['is_active']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['chip_model', 'is_active']
      }
    ]
  });

  // 实例方法
  FirmwareFile.prototype.incrementDownload = function() {
    this.download_count += 1;
    return this.save();
  };

  FirmwareFile.prototype.completeUpload = function(fileInfo) {
    this.upload_status = 'completed';
    if (fileInfo.file_size) this.file_size = fileInfo.file_size;
    if (fileInfo.file_hash) this.file_hash = fileInfo.file_hash;
    if (fileInfo.metadata) this.metadata = fileInfo.metadata;
    return this.save();
  };

  FirmwareFile.prototype.failUpload = function(errorMessage) {
    this.upload_status = 'failed';
    // 可以添加错误信息字段来记录失败原因
    return this.save();
  };

  FirmwareFile.prototype.toggleActive = function() {
    this.is_active = !this.is_active;
    return this.save();
  };

  // 类方法
  FirmwareFile.getByChipModel = async function(chipModel, activeOnly = true) {
    const whereClause = { chip_model: chipModel };
    if (activeOnly) {
      whereClause.is_active = true;
    }

    return await this.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']]
    });
  };

  FirmwareFile.getByHash = async function(fileHash) {
    return await this.findOne({
      where: { file_hash: fileHash }
    });
  };

  FirmwareFile.getActiveFiles = async function(limit = 50) {
    return await this.findAll({
      where: { is_active: true, upload_status: 'completed' },
      order: [['created_at', 'DESC']],
      limit
    });
  };

  FirmwareFile.getStats = async function(chipModel = null) {
    const whereClause = {};
    if (chipModel) {
      whereClause.chip_model = chipModel;
    }

    const total = await this.count({ where: whereClause });
    const active = await this.count({
      where: {
        ...whereClause,
        is_active: true
      }
    });
    const completed = await this.count({
      where: {
        ...whereClause,
        upload_status: 'completed'
      }
    });

    // 计算总下载次数
    const downloads = await this.sum('download_count', { where: whereClause });

    return {
      total,
      active,
      completed,
      total_downloads: downloads || 0,
      completion_rate: total > 0 ? ((completed / total) * 100).toFixed(2) : 0
    };
  };

  FirmwareFile.searchFiles = async function(searchTerm, chipModel = null, limit = 20) {
    const whereClause = {
      [sequelize.Op.or]: [
        {
          original_name: {
            [sequelize.Op.like]: `%${searchTerm}%`
          }
        },
        {
          description: {
            [sequelize.Op.like]: `%${searchTerm}%`
          }
        },
        {
          firmware_version: {
            [sequelize.Op.like]: `%${searchTerm}%`
          }
        }
      ]
    };

    if (chipModel) {
      whereClause.chip_model = chipModel;
    }

    return await this.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
      limit
    });
  };

  return FirmwareFile;
};