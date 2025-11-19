/**
 * 芯片配置模型
 * 管理不同芯片型号的烧录配置参数
 */

module.exports = (sequelize) => {
  const ChipConfig = sequelize.define('ChipConfig', {
    id: {
      type: sequelize.DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    chip_model: {
      type: sequelize.DataTypes.STRING(50),
      allowNull: false,
      comment: '芯片型号'
    },
    config_name: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: false,
      comment: '配置名称'
    },
    baud_rate: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 115200,
      comment: '波特率'
    },
    protocol: {
      type: sequelize.DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'uart',
      comment: '通信协议'
    },
    flash_size: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: 'Flash大小(bytes)'
    },
    page_size: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '页面大小(bytes)'
    },
    sector_size: {
      type: sequelize.DataTypes.INTEGER,
      allowNull: true,
      comment: '扇区大小(bytes)'
    },
    config_json: {
      type: sequelize.DataTypes.JSON,
      allowNull: true,
      comment: '配置参数JSON'
    },
    is_default: {
      type: sequelize.DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否默认配置'
    },
    is_active: {
      type: sequelize.DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: '是否启用'
    },
    description: {
      type: sequelize.DataTypes.TEXT,
      allowNull: true,
      comment: '配置描述'
    },
    created_by: {
      type: sequelize.DataTypes.STRING(100),
      allowNull: true,
      comment: '创建者'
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
    tableName: 'chip_configs',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['chip_model'],
        name: 'idx_chip_model'
      },
      {
        fields: ['is_default'],
        name: 'idx_is_default'
      },
      {
        fields: ['is_active'],
        name: 'idx_is_active'
      },
      {
        unique: true,
        fields: ['chip_model', 'config_name'],
        name: 'uk_chip_config'
      }
    ]
  });

  // 实例方法
  ChipConfig.prototype.setAsDefault = async function() {
    // 先将同型号的其他配置设为非默认
    await ChipConfig.update(
      { is_default: false },
      {
        where: {
          chip_model: this.chip_model,
          id: { [sequelize.Op.ne]: this.id }
        }
      }
    );

    // 将当前配置设为默认
    this.is_default = true;
    return this.save();
  };

  ChipConfig.prototype.toggleActive = function() {
    this.is_active = !this.is_active;
    return this.save();
  };

  ChipConfig.prototype.updateConfig = function(configData) {
    if (configData.baud_rate) this.baud_rate = configData.baud_rate;
    if (configData.protocol) this.protocol = configData.protocol;
    if (configData.flash_size) this.flash_size = configData.flash_size;
    if (configData.page_size) this.page_size = configData.page_size;
    if (configData.sector_size) this.sector_size = configData.sector_size;
    if (configData.config_json) this.config_json = configData.config_json;
    if (configData.description) this.description = configData.description;

    return this.save();
  };

  // 类方法
  ChipConfig.getByChipModel = async function(chipModel, activeOnly = true) {
    const whereClause = { chip_model: chipModel };
    if (activeOnly) {
      whereClause.is_active = true;
    }

    return await this.findAll({
      where: whereClause,
      order: [
        ['is_default', 'DESC'],
        ['created_at', 'DESC']
      ]
    });
  };

  ChipConfig.getDefaultConfig = async function(chipModel) {
    return await this.findOne({
      where: {
        chip_model: chipModel,
        is_active: true,
        is_default: true
      }
    });
  };

  ChipConfig.createOrUpdate = async function(configData) {
    const { chip_model, config_name } = configData;

    // 查找是否已存在相同配置
    const existing = await this.findOne({
      where: { chip_model, config_name }
    });

    if (existing) {
      // 更新现有配置
      return await existing.updateConfig(configData);
    } else {
      // 创建新配置
      return await this.create(configData);
    }
  };

  ChipConfig.getAvailableChipModels = async function() {
    const models = await this.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('chip_model')), 'chip_model']],
      where: { is_active: true },
      order: [['chip_model', 'ASC']]
    });

    return models.map(model => model.chip_model);
  };

  ChipConfig.getStats = async function() {
    const total = await this.count();
    const active = await this.count({
      where: { is_active: true }
    });
    const defaults = await this.count({
      where: { is_default: true }
    });

    const chipModels = await this.getAvailableChipModels();

    return {
      total,
      active,
      defaults,
      chip_models_count: chipModels.length,
      chip_models: chipModels
    };
  };

  ChipConfig.searchConfigs = async function(searchTerm, limit = 20) {
    return await this.findAll({
      where: {
        [sequelize.Op.or]: [
          {
            chip_model: {
              [sequelize.Op.like]: `%${searchTerm}%`
            }
          },
          {
            config_name: {
              [sequelize.Op.like]: `%${searchTerm}%`
            }
          },
          {
            description: {
              [sequelize.Op.like]: `%${searchTerm}%`
            }
          }
        ],
        is_active: true
      },
      order: [
        ['is_default', 'DESC'],
        ['created_at', 'DESC']
      ],
      limit
    });
  };

  ChipConfig.getDefaultConfigs = async function() {
    return await this.findAll({
      where: {
        is_active: true,
        is_default: true
      },
      order: [['chip_model', 'ASC']]
    });
  };

  // 验证配置数据
  ChipConfig.validateConfig = function(configData) {
    const errors = [];

    if (!configData.chip_model || configData.chip_model.trim().length === 0) {
      errors.push('芯片型号不能为空');
    }

    if (!configData.config_name || configData.config_name.trim().length === 0) {
      errors.push('配置名称不能为空');
    }

    if (configData.baud_rate && (isNaN(configData.baud_rate) || configData.baud_rate <= 0)) {
      errors.push('波特率必须是正整数');
    }

    if (configData.flash_size && (isNaN(configData.flash_size) || configData.flash_size <= 0)) {
      errors.push('Flash大小必须是正整数');
    }

    if (configData.page_size && (isNaN(configData.page_size) || configData.page_size <= 0)) {
      errors.push('页面大小必须是正整数');
    }

    if (configData.sector_size && (isNaN(configData.sector_size) || configData.sector_size <= 0)) {
      errors.push('扇区大小必须是正整数');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  };

  return ChipConfig;
};