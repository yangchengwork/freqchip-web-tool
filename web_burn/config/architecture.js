/**
 * 架构配置管理器
 * 用于统一管理不同的架构模式和配置
 */

const path = require('path');
const fs = require('fs');

// 读取环境变量
require('dotenv').config();

const ArchitectureModes = {
  LEGACY: 'legacy',     // 传统Node.js服务器架构
  VUE3: 'vue3'          // Vue3微前端架构
};

class ArchitectureManager {
  constructor() {
    this.mode = process.env.ARCHITECTURE_MODE || ArchitectureModes.LEGACY;
    this.config = this.loadConfig();
    this.validateMode();
  }

  loadConfig() {
    const config = {
      // 基础配置
      port: parseInt(process.env.PORT) || 3000,
      host: process.env.HOST || '0.0.0.0',
      nodeEnv: process.env.NODE_ENV || 'development',

      // 架构配置
      architectureMode: this.mode,

      // 安全配置
      cors: {
        origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
        credentials: true
      },

      rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15分钟
        max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 1000
      },

      // 日志配置
      logging: {
        level: process.env.LOG_LEVEL || 'info',
        fileEnabled: process.env.LOG_FILE_ENABLED === 'true',
        filePath: process.env.LOG_FILE_PATH || './logs/app.log'
      },

      // Web Serial API配置
      webSerial: {
        enabled: process.env.WEBSERIAL_ENABLED !== 'false',
        bufferSize: parseInt(process.env.WEBSERIAL_BUFFER_SIZE) || 512,
        defaultBaudRate: parseInt(process.env.WEBSERIAL_DEFAULT_BAUD_RATE) || 115200,
        supportedBaudRates: [9600, 115200, 230400, 460800, 921600]
      },

      // 静态文件配置
      static: {
        rootPath: path.join(__dirname, '../public'),
        indexPath: path.join(__dirname, '../public/index.html'),
        cacheControl: process.env.NODE_ENV === 'production' ? 'public, max-age=3600' : 'no-cache'
      },

      // 生产环境配置
      production: {
        ssl: {
          enabled: process.env.SSL_ENABLED === 'true',
          certPath: process.env.SSL_CERT_PATH,
          keyPath: process.env.SSL_KEY_PATH
        }
      },

      // Vue3微前端配置
      vue3: {
        enabled: this.mode === ArchitectureModes.VUE3,
        devServer: {
          port: parseInt(process.env.VUE3_DEV_PORT) || 8080,
          host: process.env.VUE3_DEV_HOST || 'localhost'
        },
        buildPath: path.join(__dirname, '../main-app/dist'),
        subApps: {
          serialBurn: path.join(__dirname, '../main-app/dist'),
          // 未来可以添加更多子应用
        }
      },

      // 数据库配置
      database: {
        enabled: process.env.DATABASE_ENABLED === 'true',
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 3306,
        username: process.env.DB_USER || 'freqchip_user',
        password: process.env.DB_PASSWORD || 'freqchip_dev_2024',
        database: process.env.DB_NAME || 'freqchip_burn',
        dialect: 'mysql',
        timezone: '+08:00',
        define: {
          timestamps: true,
          underscored: true,
          freezeTableName: true
        },
        pool: {
          max: parseInt(process.env.DB_POOL_MAX) || 10,
          min: parseInt(process.env.DB_POOL_MIN) || 0,
          acquire: parseInt(process.env.DB_POOL_ACQUIRE) || 30000,
          idle: parseInt(process.env.DB_POOL_IDLE) || 10000
        },
        logging: process.env.DB_LOGGING === 'true' ? console.log : false,
        benchmark: process.env.DB_BENCHMARK === 'true'
      }
    };

    return config;
  }

  validateMode() {
    const validModes = Object.values(ArchitectureModes);
    if (!validModes.includes(this.mode)) {
      console.warn(`[WARNING] Invalid architecture mode: ${this.mode}. Falling back to ${ArchitectureModes.LEGACY}`);
      this.mode = ArchitectureModes.LEGACY;
      this.config.architectureMode = this.mode;
    }
  }

  isVue3Mode() {
    return this.mode === ArchitectureModes.VUE3;
  }

  isLegacyMode() {
    return this.mode === ArchitectureModes.LEGACY;
  }

  getServerConfig() {
    return {
      port: this.config.port,
      host: this.config.host
    };
  }

  getStaticConfig() {
    if (this.isVue3Mode()) {
      return {
        rootPath: this.config.vue3.buildPath,
        indexPath: path.join(this.config.vue3.buildPath, 'index.html'),
        spa: true
      };
    }

    return {
      rootPath: this.config.static.rootPath,
      indexPath: this.config.static.indexPath,
      spa: false
    };
  }

  getMiddlewareConfig() {
    return {
      helmet: this.getHelmetConfig(),
      cors: this.config.cors,
      rateLimit: this.config.rateLimit,
      logging: this.config.logging
    };
  }

  getHelmetConfig() {
    const helmetConfig = {
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: this.config.webSerial.enabled
            ? ["'self'", "'unsafe-inline'"] // Web Serial API需要内联脚本
            : ["'self'"],
          connectSrc: ["'self'", "https:", "wss:"],
          imgSrc: ["'self'", "data:", "https:"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: this.config.webSerial.enabled ? false : true,
    };

    // 生产环境加强安全配置
    if (this.config.nodeEnv === 'production') {
      helmetConfig.hsts = {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
      };
    }

    return helmetConfig;
  }

  getApiRoutes() {
    const routes = [
      { path: '/api/status', handler: 'statusHandler' },
      { path: '/api/webserial-support', handler: 'webSerialSupportHandler' },
      { path: '/api/security-info', handler: 'securityInfoHandler' },
      { path: '/health', handler: 'healthHandler' }
    ];

    // Vue3模式下添加额外的API路由
    if (this.isVue3Mode()) {
      routes.push(
        { path: '/api/vue-config', handler: 'vueConfigHandler' }
      );
    }

    return routes;
  }

  getStartupInfo() {
    return {
      mode: this.mode,
      port: this.config.port,
      host: this.config.host,
      environment: this.config.nodeEnv,
      webSerialEnabled: this.config.webSerial.enabled,
      staticPath: this.getStaticConfig().rootPath,
      timestamp: new Date().toISOString()
    };
  }

  // 检查Vue3构建文件是否存在
  checkVue3Build() {
    if (!this.isVue3Mode()) {
      return true;
    }

    const buildPath = this.config.vue3.buildPath;
    const indexPath = path.join(buildPath, 'index.html');

    if (!fs.existsSync(buildPath)) {
      console.error(`[ERROR] Vue3 build directory not found: ${buildPath}`);
      console.error('[ERROR] Please run "npm run build:vue3" first');
      return false;
    }

    if (!fs.existsSync(indexPath)) {
      console.error(`[ERROR] Vue3 index.html not found: ${indexPath}`);
      console.error('[ERROR] Please check your Vue3 build process');
      return false;
    }

    return true;
  }

  // 获取环境变量提示
  getEnvironmentHints() {
    const hints = [];

    if (this.config.nodeEnv === 'development') {
      hints.push('Development mode enabled');
    }

    if (this.config.webSerial.enabled) {
      hints.push('Web Serial API enabled');
    }

    if (this.isVue3Mode()) {
      hints.push('Vue3 micro-frontend architecture');
    } else {
      hints.push('Legacy Node.js architecture');
    }

    if (this.config.production.ssl.enabled) {
      hints.push('SSL enabled');
    }

    if (this.config.database.enabled) {
      hints.push('Database connectivity enabled');
    }

    return hints;
  }

  // 检查数据库是否启用
  isDatabaseEnabled() {
    return this.config.database.enabled;
  }

  // 获取数据库配置
  getDatabaseConfig() {
    return this.config.database;
  }

  // 验证数据库配置
  validateDatabaseConfig() {
    const dbConfig = this.config.database;

    if (!dbConfig.enabled) {
      return { valid: true, message: 'Database disabled' };
    }

    const required = ['host', 'port', 'username', 'password', 'database'];
    const missing = required.filter(key => !dbConfig[key]);

    if (missing.length > 0) {
      return {
        valid: false,
        message: `Missing database configuration: ${missing.join(', ')}`
      };
    }

    return { valid: true, message: 'Database configuration valid' };
  }
}

module.exports = {
  ArchitectureManager,
  ArchitectureModes
};