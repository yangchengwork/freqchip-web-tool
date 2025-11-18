const express = require('express');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';

// 安全中间件配置
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'", "'unsafe-inline'"], // Web Serial API需要内联脚本
      connectSrc: ["'self'", "https:", "wss:"],
      imgSrc: ["'self'", "data:", "https:"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false, // Web Serial API需要
}));

// CORS配置
const corsOptions = {
  origin: NODE_ENV === 'production'
    ? ['https://www.gumpyang.com.cn', 'https://gumpyang.com.cn']
    : ['http://localhost:3000', 'http://127.0.0.1:3000'],
  optionsSuccessStatus: 200,
  credentials: true
};
app.use(cors(corsOptions));

// 速率限制配置
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: NODE_ENV === 'production' ? 50 : 1000, // 生产环境更严格
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// API特定的更严格的速率限制
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1分钟
  max: NODE_ENV === 'production' ? 10 : 100,
  message: {
    error: 'Too many API requests, please try again later.',
    retryAfter: '1 minute'
  }
});

// 日志记录
if (NODE_ENV === 'production') {
  app.use(morgan('combined'));
} else {
  app.use(morgan('dev'));
}

// 请求体解析（为了安全，只解析JSON）
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 安全的静态文件服务函数
function serveStaticFileSafe(filePath, contentType, res) {
  // 安全检查：防止路径遍历攻击
  const safePath = path.resolve(filePath);
  const rootPath = path.resolve(__dirname, 'public');

  if (!safePath.startsWith(rootPath)) {
    console.error(`[SECURITY] Path traversal attempt: ${filePath}`);
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Access denied' }));
    return;
  }

  fs.readFile(safePath, (err, data) => {
    if (err) {
      console.error(`Error serving ${safePath}:`, err);
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'File not found' }));
      } else if (err.code === 'EACCES') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Access denied' }));
      } else {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
      return;
    }

    // 设置安全头
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': NODE_ENV === 'production' ? 'public, max-age=3600' : 'no-cache'
    });
    res.end(data);
  });
}

// 路由定义
// 主页 - 工具选择页面
app.get(['/', '/index.html'], (req, res) => {
  serveStaticFileSafe(path.join(__dirname, 'public', 'index.html'), 'text/html', res);
});

// 开发烧录工具页面
app.get(['/develop/', '/develop'], (req, res) => {
  serveStaticFileSafe(path.join(__dirname, 'public', 'develop', 'index.html'), 'text/html', res);
});

// 编程器烧录工具页面
app.get(['/programmer/', '/programmer'], (req, res) => {
  serveStaticFileSafe(path.join(__dirname, 'public', 'programmer', 'index.html'), 'text/html', res);
});

// 静态资源服务 - 使用express.static中间件
app.use('/css', express.static(path.join(__dirname, 'public', 'css')));
app.use('/js', express.static(path.join(__dirname, 'public', 'js')));
app.use('/images', express.static(path.join(__dirname, 'public', 'images')));
app.use('/fonts', express.static(path.join(__dirname, 'public', 'fonts')));

// API路由
app.get('/api/status', apiLimiter, (req, res) => {
  res.json({
    status: 'ok',
    message: 'FreqChip Web Burn Tool is running',
    timestamp: new Date().toISOString(),
    version: require('./package.json').version,
    environment: NODE_ENV
  });
});

// 健康检查端点
app.get('/health', apiLimiter, (req, res) => {
  res.json({
    status: 'healthy',
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    timestamp: new Date().toISOString()
  });
});

// Web Serial API支持检查
app.get('/api/webserial-support', apiLimiter, (req, res) => {
  res.json({
    supported: true, // 假设浏览器支持
    message: 'Web Serial API is supported in modern browsers',
    requirements: {
      browsers: ['Chrome', 'Edge', 'Opera'],
      https: true,
      userGesture: true
    }
  });
});

// 安全头部信息端点
app.get('/api/security-info', apiLimiter, (req, res) => {
  res.json({
    securityHeaders: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'X-XSS-Protection': '1; mode=block',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      'Content-Security-Policy': 'default-src \'self\''
    },
    rateLimit: {
      window: '15 minutes',
      maxRequests: NODE_ENV === 'production' ? 50 : 1000
    }
  });
});

// 404处理
app.use((req, res) => {
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    error: 'Page not found',
    path: req.url,
    method: req.method
  }));
});

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.stack);
  res.writeHead(500, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    error: 'Internal server error',
    message: NODE_ENV === 'development' ? err.message : 'Something went wrong'
  }));
});

// 优雅关闭处理
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`🚀 FreqChip Web Burn Tool started successfully`);
  console.log(`📍 Server: http://${HOST}:${PORT}/`);
  console.log(`🌍 Environment: ${NODE_ENV}`);
  console.log(`🔒 Security: Enabled with Helmet and Rate Limiting`);
  console.log(`📊 Health Check: http://${HOST}:${PORT}/health`);
  console.log(`Press Ctrl+C to stop the server`);
});

module.exports = app;