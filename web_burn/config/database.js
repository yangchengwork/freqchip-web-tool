/**
 * 数据库连接管理模块
 * 基于Sequelize的MySQL数据库连接和模型管理
 */

const { Sequelize } = require('sequelize');
const { ArchitectureManager } = require('./architecture');

class DatabaseManager {
  constructor() {
    this.architecture = new ArchitectureManager();
    this.sequelize = null;
    this.models = {};
    this.isConnected = false;
  }

  /**
   * 初始化数据库连接
   */
  async initialize() {
    try {
      // 检查数据库是否启用
      if (!this.architecture.isDatabaseEnabled()) {
        console.log('[DATABASE] Database disabled in configuration');
        return false;
      }

      // 验证数据库配置
      const validation = this.architecture.validateDatabaseConfig();
      if (!validation.valid) {
        throw new Error(`Database configuration error: ${validation.message}`);
      }

      const dbConfig = this.architecture.getDatabaseConfig();

      console.log('[DATABASE] Initializing database connection...');
      console.log(`[DATABASE] Host: ${dbConfig.host}:${dbConfig.port}`);
      console.log(`[DATABASE] Database: ${dbConfig.database}`);
      console.log(`[DATABASE] User: ${dbConfig.username}`);

      // 创建Sequelize实例
      this.sequelize = new Sequelize(
        dbConfig.database,
        dbConfig.username,
        dbConfig.password,
        {
          host: dbConfig.host,
          port: dbConfig.port,
          dialect: dbConfig.dialect,
          timezone: dbConfig.timezone,
          define: dbConfig.define,
          pool: dbConfig.pool,
          logging: dbConfig.logging,
          benchmark: dbConfig.benchmark,

          // 连接配置
          acquireTimeoutMillis: 60000,
          createDatabaseIfNotExists: false,

          // 重试配置
          retry: {
            max: 3,
            timeout: 5000,
          },

          // 错误处理
          dialectOptions: {
            connectTimeout: 60000,
            charset: 'utf8mb4',
            collate: 'utf8mb4_unicode_ci',
            supportBigNumbers: true,
            bigNumberStrings: true,
            dateStrings: false,
            typeCast: function (field, next) {
              if (field.type === 'DATETIME' || field.type === 'TIMESTAMP') {
                return new Date(field.string());
              }
              return next();
            },
          }
        }
      );

      // 测试连接
      await this.testConnection();

      // 初始化模型
      await this.initializeModels();

      // 同步数据库（开发环境）
      if (this.architecture.config.nodeEnv === 'development') {
        await this.syncDatabase();
      }

      this.isConnected = true;
      console.log('[DATABASE] Database connection established successfully');

      return true;

    } catch (error) {
      console.error('[DATABASE] Failed to initialize database:', error.message);
      this.isConnected = false;
      throw error;
    }
  }

  /**
   * 测试数据库连接
   */
  async testConnection() {
    try {
      await this.sequelize.authenticate();
      console.log('[DATABASE] Database connection test successful');
      return true;
    } catch (error) {
      console.error('[DATABASE] Database connection test failed:', error.message);
      throw error;
    }
  }

  /**
   * 初始化数据模型
   */
  async initializeModels() {
    try {
      // 导入并初始化模型
      const BurnRecord = require('../models/BurnRecord');
      const FirmwareFile = require('../models/FirmwareFile');
      const ChipConfig = require('../models/ChipConfig');
      const SystemLog = require('../models/SystemLog');

      // 注册模型
      this.models.BurnRecord = BurnRecord(this.sequelize);
      this.models.FirmwareFile = FirmwareFile(this.sequelize);
      this.models.ChipConfig = ChipConfig(this.sequelize);
      this.models.SystemLog = SystemLog(this.sequelize);

      // 设置模型关联
      this.setupAssociations();

      console.log('[DATABASE] Models initialized successfully');

    } catch (error) {
      console.error('[DATABASE] Failed to initialize models:', error.message);
      throw error;
    }
  }

  /**
   * 设置模型关联关系
   */
  setupAssociations() {
    const { BurnRecord, FirmwareFile, ChipConfig, SystemLog } = this.models;

    // 烧录记录与固件文件关联
    BurnRecord.belongsTo(FirmwareFile, {
      foreignKey: 'firmware_file_id',
      as: 'firmware'
    });

    FirmwareFile.hasMany(BurnRecord, {
      foreignKey: 'firmware_file_id',
      as: 'burnRecords'
    });

    // 烧录记录与芯片配置关联
    BurnRecord.belongsTo(ChipConfig, {
      foreignKey: 'chip_config_id',
      as: 'chipConfig'
    });

    ChipConfig.hasMany(BurnRecord, {
      foreignKey: 'chip_config_id',
      as: 'burnRecords'
    });

    console.log('[DATABASE] Model associations established');
  }

  /**
   * 同步数据库结构
   */
  async syncDatabase(options = {}) {
    try {
      const syncOptions = {
        force: false,
        alter: this.architecture.config.nodeEnv === 'development',
        ...options
      };

      await this.sequelize.sync(syncOptions);
      console.log('[DATABASE] Database synchronized successfully');

    } catch (error) {
      console.error('[DATABASE] Failed to synchronize database:', error.message);
      throw error;
    }
  }

  /**
   * 获取数据库连接状态
   */
  getStatus() {
    return {
      connected: this.isConnected,
      config: this.isConnected ? {
        host: this.architecture.config.database.host,
        port: this.architecture.config.database.port,
        database: this.architecture.config.database.database,
        dialect: this.architecture.config.database.dialect
      } : null,
      models: Object.keys(this.models),
      sequelize: this.sequelize ? 'initialized' : 'not initialized'
    };
  }

  /**
   * 获取Sequelize实例
   */
  getSequelize() {
    if (!this.sequelize) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.sequelize;
  }

  /**
   * 获取指定模型
   */
  getModel(modelName) {
    if (!this.models[modelName]) {
      throw new Error(`Model '${modelName}' not found. Available models: ${Object.keys(this.models).join(', ')}`);
    }
    return this.models[modelName];
  }

  /**
   * 开始事务
   */
  async beginTransaction(options = {}) {
    if (!this.sequelize) {
      throw new Error('Database not initialized');
    }
    return await this.sequelize.transaction(options);
  }

  /**
   * 执行原生SQL查询
   */
  async query(sql, options = {}) {
    if (!this.sequelize) {
      throw new Error('Database not initialized');
    }
    return await this.sequelize.query(sql, options);
  }

  /**
   * 关闭数据库连接
   */
  async close() {
    try {
      if (this.sequelize) {
        await this.sequelize.close();
        this.isConnected = false;
        console.log('[DATABASE] Database connection closed');
      }
    } catch (error) {
      console.error('[DATABASE] Error closing database connection:', error.message);
      throw error;
    }
  }

  /**
   * 数据库健康检查
   */
  async healthCheck() {
    try {
      if (!this.isConnected || !this.sequelize) {
        return {
          status: 'unhealthy',
          message: 'Database not connected',
          timestamp: new Date().toISOString()
        };
      }

      // 执行简单查询测试连接
      await this.sequelize.query('SELECT 1 as ping');

      return {
        status: 'healthy',
        message: 'Database connection OK',
        timestamp: new Date().toISOString(),
        details: {
          host: this.architecture.config.database.host,
          database: this.architecture.config.database.database,
          modelsCount: Object.keys(this.models).length
        }
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        message: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * 获取数据库统计信息
   */
  async getStats() {
    try {
      if (!this.isConnected) {
        return null;
      }

      const stats = {};

      // 获取各表的记录数
      for (const [modelName, model] of Object.entries(this.models)) {
        try {
          const count = await model.count();
          stats[modelName.toLowerCase() + 'Count'] = count;
        } catch (error) {
          console.warn(`[DATABASE] Failed to get count for ${modelName}:`, error.message);
          stats[modelName.toLowerCase() + 'Count'] = -1;
        }
      }

      return {
        ...stats,
        totalModels: Object.keys(this.models).length,
        connectionPool: this.sequelize.connectionManager.pool,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('[DATABASE] Failed to get database stats:', error.message);
      return null;
    }
  }
}

module.exports = DatabaseManager;