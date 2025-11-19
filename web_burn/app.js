#!/usr/bin/env node

/**
 * FreqChip Web烧录工具统一启动脚本
 * 支持多种架构模式和配置管理
 */

const express = require('express');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');

// 导入架构管理器
const { ArchitectureManager, ArchitectureModes } = require('./config/architecture');

// 导入数据库管理器
const DatabaseManager = require('./config/database');

class FreqChipWebBurnApp {
  constructor() {
    this.architecture = new ArchitectureManager();
    this.database = new DatabaseManager();
    this.app = express();
    this.server = null;

    console.log('🚀 Initializing FreqChip Web Burn Tool...');
    console.log(`📋 Architecture Mode: ${this.architecture.mode.toUpperCase()}`);
    console.log(`🌍 Environment: ${this.architecture.config.nodeEnv}`);
    console.log(`🗄️  Database: ${this.architecture.isDatabaseEnabled() ? 'Enabled' : 'Disabled'}`);
  }

  async initialize() {
    try {
      // 验证环境配置
      await this.validateEnvironment();

      // 初始化数据库连接
      if (this.architecture.isDatabaseEnabled()) {
        console.log('🗄️  Initializing database connection...');
        await this.database.initialize();
        console.log('✅ Database connection established');
      }

      // 设置中间件
      this.setupMiddleware();

      // 设置路由
      this.setupRoutes();

      // 设置静态文件服务
      this.setupStaticFiles();

      // 设置错误处理
      this.setupErrorHandling();

      console.log('✅ Application initialized successfully');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize application:', error.message);
      return false;
    }
  }

  async validateEnvironment() {
    // 检查Vue3构建文件（如果使用Vue3模式）
    if (!this.architecture.checkVue3Build()) {
      throw new Error('Vue3 build files are missing');
    }

    // 检查必要的目录
    const staticConfig = this.architecture.getStaticConfig();
    if (!fs.existsSync(staticConfig.rootPath)) {
      console.warn(`[WARNING] Static files directory not found: ${staticConfig.rootPath}`);
    }

    // 创建日志目录（如果需要）
    if (this.architecture.config.logging.fileEnabled) {
      const logDir = path.dirname(this.architecture.config.logging.filePath);
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
        console.log(`📁 Created log directory: ${logDir}`);
      }
    }
  }

  setupMiddleware() {
    const middlewareConfig = this.architecture.getMiddlewareConfig();

    // 安全中间件
    this.app.use(helmet(middlewareConfig.helmet));

    // CORS配置
    this.app.use(cors(middlewareConfig.cors));

    // 速率限制
    const limiter = rateLimit(middlewareConfig.rateLimit);
    this.app.use(limiter);

    // API特定速率限制
    const apiLimiter = rateLimit({
      windowMs: 1 * 60 * 1000, // 1分钟
      max: this.architecture.config.nodeEnv === 'production' ? 10 : 100,
      message: {
        error: 'Too many API requests, please try again later.',
        retryAfter: '1 minute'
      }
    });

    // 日志记录
    if (this.architecture.config.logging.fileEnabled) {
      const logStream = fs.createWriteStream(this.architecture.config.logging.filePath, { flags: 'a' });
      this.app.use(morgan('combined', { stream: logStream }));
    }

    this.app.use(morgan(this.architecture.config.nodeEnv === 'production' ? 'combined' : 'dev'));

    // 请求体解析
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // 存储API限制器供路由使用
    this.apiLimiter = apiLimiter;
  }

  setupRoutes() {
    const routes = this.architecture.getApiRoutes();

    // API状态检查
    this.app.get('/api/status', this.apiLimiter, this.statusHandler.bind(this));

    // Web Serial API支持检查
    this.app.get('/api/webserial-support', this.apiLimiter, this.webSerialSupportHandler.bind(this));

    // 安全信息
    this.app.get('/api/security-info', this.apiLimiter, this.securityInfoHandler.bind(this));

    // 健康检查
    this.app.get('/health', this.apiLimiter, this.healthHandler.bind(this));

    // Vue3配置（如果启用）
    if (this.architecture.isVue3Mode()) {
      this.app.get('/api/vue-config', this.apiLimiter, this.vueConfigHandler.bind(this));
    }

    // 数据库相关API（如果启用）
    if (this.architecture.isDatabaseEnabled()) {
      this.app.get('/api/database/status', this.apiLimiter, this.databaseStatusHandler.bind(this));
      this.app.get('/api/database/health', this.apiLimiter, this.databaseHealthHandler.bind(this));
      this.app.get('/api/database/stats', this.apiLimiter, this.databaseStatsHandler.bind(this));
    }

    // 开发模式的额外API
    if (this.architecture.config.nodeEnv === 'development') {
      this.app.get('/api/debug', this.debugHandler.bind(this));
    }
  }

  setupStaticFiles() {
    const staticConfig = this.architecture.getStaticConfig();

    if (this.architecture.isVue3Mode()) {
      // Vue3 SPA模式
      this.app.use(express.static(staticConfig.rootPath, {
        maxAge: this.architecture.config.static.cacheControl,
        index: 'index.html'
      }));

      // SPA路由支持 - 所有路由都返回index.html
      this.app.get('*', (req, res) => {
        res.sendFile(staticConfig.indexPath);
      });

    } else {
      // 传统多页面模式
      this.app.use(express.static(staticConfig.rootPath, {
        maxAge: this.architecture.config.static.cacheControl
      }));

      // 主页路由
      this.app.get(['/', '/index.html'], (req, res) => {
        res.sendFile(staticConfig.indexPath);
      });

      // 开发烧录工具页面
      this.app.get(['/develop/', '/develop'], (req, res) => {
        const developPath = path.join(staticConfig.rootPath, 'develop', 'index.html');
        res.sendFile(developPath);
      });

      // 编程器烧录工具页面
      this.app.get(['/programmer/', '/programmer'], (req, res) => {
        const programmerPath = path.join(staticConfig.rootPath, 'programmer', 'index.html');
        res.sendFile(programmerPath);
      });
    }
  }

  setupErrorHandling() {
    // 404处理
    this.app.use((req, res) => {
      res.status(404).json({
        error: 'Page not found',
        path: req.url,
        method: req.method
      });
    });

    // 全局错误处理
    this.app.use((err, req, res, next) => {
      console.error('[ERROR]', err.stack);

      const isDevelopment = this.architecture.config.nodeEnv === 'development';

      res.status(500).json({
        error: 'Internal server error',
        message: isDevelopment ? err.message : 'Something went wrong',
        ...(isDevelopment && { stack: err.stack })
      });
    });
  }

  // API处理器
  statusHandler(req, res) {
    res.json({
      status: 'ok',
      message: 'FreqChip Web Burn Tool is running',
      timestamp: new Date().toISOString(),
      version: require('./package.json').version,
      environment: this.architecture.config.nodeEnv,
      architecture: this.architecture.mode,
      webSerialEnabled: this.architecture.config.webSerial.enabled
    });
  }

  webSerialSupportHandler(req, res) {
    const config = this.architecture.config.webSerial;
    res.json({
      supported: config.enabled,
      message: config.enabled ? 'Web Serial API is enabled' : 'Web Serial API is disabled',
      requirements: {
        browsers: ['Chrome', 'Edge', 'Opera'],
        https: true,
        userGesture: true
      },
      config: {
        bufferSize: config.bufferSize,
        defaultBaudRate: config.defaultBaudRate,
        supportedBaudRates: config.supportedBaudRates
      }
    });
  }

  securityInfoHandler(req, res) {
    res.json({
      securityHeaders: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'X-XSS-Protection': '1; mode=block',
        'Strict-Transport-Security': this.architecture.config.nodeEnv === 'production' ? 'max-age=31536000; includeSubDomains' : 'disabled',
        'Content-Security-Policy': 'enabled'
      },
      rateLimit: {
        window: `${this.architecture.config.rateLimit.windowMs / 1000} seconds`,
        maxRequests: this.architecture.config.rateLimit.max
      },
      cors: this.architecture.config.cors
    });
  }

  async healthHandler(req, res) {
    const healthData = {
      status: 'healthy',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString(),
      architecture: this.architecture.mode,
      webSerial: this.architecture.config.webSerial.enabled
    };

    // 添加数据库健康状态
    if (this.architecture.isDatabaseEnabled()) {
      try {
        const dbHealth = await this.database.healthCheck();
        healthData.database = dbHealth;

        // 如果数据库不健康，整体状态变为不健康
        if (dbHealth.status !== 'healthy') {
          healthData.status = 'degraded';
        }
      } catch (error) {
        healthData.database = {
          status: 'unhealthy',
          message: error.message,
          timestamp: new Date().toISOString()
        };
        healthData.status = 'degraded';
      }
    } else {
      healthData.database = { status: 'disabled' };
    }

    const statusCode = healthData.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(healthData);
  }

  vueConfigHandler(req, res) {
    if (!this.architecture.isVue3Mode()) {
      return res.status(404).json({ error: 'Vue3 mode not enabled' });
    }

    res.json({
      mode: 'vue3',
      buildPath: this.architecture.config.vue3.buildPath,
      spa: true,
      subApps: Object.keys(this.architecture.config.vue3.subApps)
    });
  }

  debugHandler(req, res) {
    if (this.architecture.config.nodeEnv !== 'development') {
      return res.status(403).json({ error: 'Debug mode not available in production' });
    }

    const debugInfo = {
      startupInfo: this.architecture.getStartupInfo(),
      environmentHints: this.architecture.getEnvironmentHints(),
      config: {
        architectureMode: this.architecture.config.architectureMode,
        webSerial: this.architecture.config.webSerial,
        static: this.architecture.getStaticConfig()
      }
    };

    // 添加数据库调试信息
    if (this.architecture.isDatabaseEnabled()) {
      debugInfo.database = {
        enabled: true,
        status: this.database.getStatus(),
        config: this.architecture.getDatabaseConfig()
      };
    } else {
      debugInfo.database = { enabled: false };
    }

    res.json(debugInfo);
  }

  // 数据库状态处理器
  async databaseStatusHandler(req, res) {
    try {
      if (!this.architecture.isDatabaseEnabled()) {
        return res.status(503).json({
          error: 'Database disabled',
          message: 'Database is not enabled in current configuration'
        });
      }

      const status = this.database.getStatus();
      res.json({
        status: 'ok',
        database: status,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      console.error('[DATABASE] Status check failed:', error.message);
      res.status(500).json({
        error: 'Database status check failed',
        message: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  // 数据库健康检查处理器
  async databaseHealthHandler(req, res) {
    try {
      if (!this.architecture.isDatabaseEnabled()) {
        return res.status(503).json({
          status: 'unhealthy',
          message: 'Database is disabled',
          timestamp: new Date().toISOString()
        });
      }

      const health = await this.database.healthCheck();
      const statusCode = health.status === 'healthy' ? 200 : 503;

      res.status(statusCode).json(health);

    } catch (error) {
      console.error('[DATABASE] Health check failed:', error.message);
      res.status(500).json({
        status: 'unhealthy',
        message: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  // 数据库统计信息处理器
  async databaseStatsHandler(req, res) {
    try {
      if (!this.architecture.isDatabaseEnabled()) {
        return res.status(503).json({
          error: 'Database disabled',
          message: 'Database is not enabled in current configuration'
        });
      }

      const stats = await this.database.getStats();
      res.json({
        status: 'ok',
        data: stats,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      console.error('[DATABASE] Stats retrieval failed:', error.message);
      res.status(500).json({
        error: 'Database stats retrieval failed',
        message: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  async start() {
    const serverConfig = this.architecture.getServerConfig();

    return new Promise((resolve, reject) => {
      this.server = this.app.listen(serverConfig.port, serverConfig.host, (err) => {
        if (err) {
          reject(err);
          return;
        }

        const startupInfo = this.architecture.getStartupInfo();
        console.log('\\n🎉 FreqChip Web Burn Tool started successfully!');
        console.log(`📍 Server: http://${startupInfo.host}:${startupInfo.port}/`);
        console.log(`🌍 Environment: ${startupInfo.environment}`);
        console.log(`🏗️  Architecture: ${startupInfo.mode.toUpperCase()}`);
        console.log(`🔧 Web Serial API: ${startupInfo.webSerialEnabled ? 'Enabled' : 'Disabled'}`);
        console.log(`📁 Static Path: ${startupInfo.staticPath}`);
        console.log(`⏰ Started at: ${new Date(startupInfo.timestamp).toLocaleString()}`);

        const hints = this.architecture.getEnvironmentHints();
        if (hints.length > 0) {
          console.log('\\n💡 Configuration hints:');
          hints.forEach(hint => console.log(`   - ${hint}`));
        }

        if (this.architecture.config.nodeEnv === 'development') {
          console.log('\\n🔍 Debug endpoints:');
          console.log(`   - Health: http://${startupInfo.host}:${startupInfo.port}/health`);
          console.log(`   - Status: http://${startupInfo.host}:${startupInfo.port}/api/status`);
          console.log(`   - Debug: http://${startupInfo.host}:${startupInfo.port}/api/debug`);
        }

        console.log('\\nPress Ctrl+C to stop the server\\n');

        resolve();
      });

      // 优雅关闭处理
      this.setupGracefulShutdown();
    });
  }

  setupGracefulShutdown() {
    const shutdown = (signal) => {
      console.log(`\\n${signal} received, shutting down gracefully...`);

      if (this.server) {
        this.server.close(() => {
          console.log('✅ Server closed successfully');
          process.exit(0);
        });
      } else {
        process.exit(0);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }

  async stop() {
    if (this.server) {
      return new Promise((resolve) => {
        this.server.close(resolve);
      });
    }
  }
}

// 如果直接运行此文件，则启动应用
if (require.main === module) {
  const app = new FreqChipWebBurnApp();

  app.initialize()
    .then(() => app.start())
    .catch(error => {
      console.error('Failed to start application:', error);
      process.exit(1);
    });
}

module.exports = FreqChipWebBurnApp;