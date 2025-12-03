# 架构指南

## 概述

FreqChip Web烧录工具支持多种架构模式，从传统的Node.js多页面应用到现代化的Vue3微前端架构。本文档详细说明了如何配置和使用这些不同的架构模式。

## 支持的架构模式

### 1. Legacy模式 (传统架构)

**特点：**
- 基于原生Node.js + Express
- 多页面应用(MPA)
- 简单的服务器端渲染
- 适合快速部署和简单场景

**使用方法：**
```bash
# 启动Legacy模式
ARCHITECTURE_MODE=legacy npm run dev
# 或者
npm run legacy
```

**文件结构：**
```
web_burn/
├── server.js              # Legacy模式主服务器文件
├── public/
│   ├── index.html         # 主页
│   ├── develop/           # 开发烧录工具页面
│   └── programmer/        # 编程器烧录工具页面
└── css/                   # 样式文件
```

### 2. Vue3模式 (微前端架构)

**特点：**
- 基于Vue3 + Element Plus
- 单页面应用(SPA)
- 组件化开发
- 现代化的用户体验
- 支持Web Serial API

**使用方法：**
```bash
# 构建Vue3应用
npm run build:vue3

# 启动Vue3模式
ARCHITECTURE_MODE=vue3 npm run dev
# 或者
npm run dev:vue3
```

**文件结构：**
```
web_burn/
├── app.js                 # 统一启动脚本
├── main-app/              # Vue3微前端主应用
│   ├── src/
│   │   ├── views/         # 页面组件
│   │   ├── components/    # 通用组件
│   │   └── utils/         # 工具函数
│   ├── dist/              # 构建输出
│   └── package.json
└── public/                # Legacy静态文件(备用)
```

## 环境配置

### 环境变量配置

项目支持通过环境变量进行配置，主要的配置文件：

- `.env` - 默认配置
- `.env.development` - 开发环境配置
- `.env.production` - 生产环境配置
- `.env.example` - 配置示例

### 关键配置项

```bash
# 架构模式
ARCHITECTURE_MODE=legacy|vue3

# 服务器配置
PORT=3000
HOST=0.0.0.0

# Web Serial API
WEBSERIAL_ENABLED=true
WEBSERIAL_BUFFER_SIZE=512
WEBSERIAL_DEFAULT_BAUD_RATE=115200

# 安全配置
CORS_ORIGIN=http://localhost:3000
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000

# 日志配置
LOG_LEVEL=info|debug|warn|error
LOG_FILE_ENABLED=true|false
```

## 部署指南

### 开发环境部署

1. **安装依赖：**
```bash
npm install
npm run install:vue3  # 如果使用Vue3模式
```

2. **构建Vue3应用（如果使用Vue3模式）：**
```bash
npm run build:vue3:dev
```

3. **启动开发服务器：**
```bash
npm run dev              # 使用默认架构
npm run dev:legacy       # 强制使用Legacy模式
npm run dev:vue3         # 强制使用Vue3模式
```

### 生产环境部署

1. **环境准备：**
```bash
# 复制环境配置
cp .env.example .env
cp .env.production .env

# 安装生产依赖
npm ci --production
npm run install:vue3
```

2. **构建生产版本：**
```bash
npm run build:vue3
```

3. **启动生产服务器：**
```bash
NODE_ENV=production npm start
```

4. **使用PM2管理进程（推荐）：**
```bash
# 安装PM2
npm install -g pm2

# 创建PM2配置文件
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'freqchip-web-burn',
    script: './app.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'development',
      ARCHITECTURE_MODE: 'vue3'
    },
    env_production: {
      NODE_ENV: 'production',
      ARCHITECTURE_MODE: 'vue3'
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
EOF

# 启动应用
pm2 start ecosystem.config.js --env production

# 保存PM2配置
pm2 save
pm2 startup
```

## 架构切换

### 运行时切换

可以通过环境变量在运行时切换架构：

```bash
# Legacy模式
ARCHITECTURE_MODE=legacy npm start

# Vue3模式
ARCHITECTURE_MODE=vue3 npm start
```

### 配置文件切换

在`.env`文件中修改：
```bash
ARCHITECTURE_MODE=vue3  # 切换到Vue3模式
# 或
ARCHITECTURE_MODE=legacy  # 切换到Legacy模式
```

## 安全配置

### 开发环境安全配置

```bash
# 宽松的CORS配置
CORS_ORIGIN=http://localhost:3000,http://127.0.0.1:3000

# 较高的请求限制
RATE_LIMIT_MAX_REQUESTS=1000

# 详细日志
LOG_LEVEL=debug
```

### 生产环境安全配置

```bash
# 严格的CORS配置
CORS_ORIGIN=https://www.gumpyang.com.cn

# 严格的请求限制
RATE_LIMIT_MAX_REQUESTS=50

# 安全日志级别
LOG_LEVEL=warn

# 启用HTTPS
SSL_ENABLED=true
SSL_CERT_PATH=/etc/ssl/certs/cert.pem
SSL_KEY_PATH=/etc/ssl/private/key.pem
```

## API端点

### 通用端点

- `GET /api/status` - 服务器状态
- `GET /health` - 健康检查
- `GET /api/security-info` - 安全信息

### Web Serial API端点

- `GET /api/webserial-support` - Web Serial API支持检查

### Vue3专用端点

- `GET /api/vue-config` - Vue3配置信息（仅Vue3模式）

### 开发端点

- `GET /api/debug` - 调试信息（仅开发环境）

## 故障排查

### 常见问题

1. **Vue3构建失败**
```bash
# 检查Node.js版本
node --version  # 需要 >= 18.0.0

# 清理并重新安装
npm run clean:vue3
npm run install:vue3
```

2. **Web Serial API不工作**
- 检查浏览器支持（需要Chrome、Edge或Opera）
- 确保使用HTTPS或localhost
- 检查用户手势要求

3. **架构切换失败**
```bash
# 检查环境变量
echo $ARCHITECTURE_MODE

# 检查配置文件
cat .env | grep ARCHITECTURE_MODE
```

4. **静态文件404错误**
```bash
# Vue3模式：检查构建文件
ls -la main-app/dist/

# Legacy模式：检查public目录
ls -la public/
```

### 日志分析

开发环境日志：
```bash
# 实时查看日志
tail -f logs/app.log

# 查看错误日志
grep ERROR logs/app.log
```

生产环境日志：
```bash
# 使用PM2查看日志
pm2 logs freqchip-web-burn

# 查看特定级别日志
grep "WARN\|ERROR" logs/app.log
```

## 性能优化

### Vue3模式优化

1. **代码分割：**
```javascript
// 在Vue Router中使用懒加载
const SerialBurn = () => import('./views/SerialBurn.vue')
```

2. **资源优化：**
```bash
# 启用Gzip压缩
npm install compression

# 使用CDN
# 配置静态资源CDN
```

3. **缓存策略：**
```javascript
// 设置适当的缓存头
app.use(express.static('dist', {
  maxAge: '1y',
  etag: true
}))
```

### Legacy模式优化

1. **静态文件优化：**
```bash
# 压缩CSS和JS文件
npm install -g uglify-js clean-css-cli

# 启用文件压缩
```

2. **缓存策略：**
```javascript
// 设置静态文件缓存
app.use(express.static('public', {
  maxAge: '1h',
  etag: true
}))
```

## 监控和维护

### 健康检查

```bash
# 检查服务状态
curl http://localhost:3000/health

# 检查API状态
curl http://localhost:3000/api/status
```

### 性能监控

```bash
# 使用PM2监控
pm2 monit

# 查看进程状态
pm2 status

# 重启服务
pm2 restart freqchip-web-burn
```

### 备份策略

1. **代码备份：**
```bash
# Git备份
git add .
git commit -m "Backup before deployment"
git push origin main
```

2. **配置备份：**
```bash
# 备份环境配置
cp .env .env.backup.$(date +%Y%m%d)
```

3. **日志轮转：**
```bash
# 配置logrotate
sudo nano /etc/logrotate.d/freqchip-web-burn
```

## 未来扩展

### 计划中的功能

1. **Docker容器化支持**
2. **Kubernetes部署支持**
3. **多语言国际化**
4. **主题切换功能**
5. **插件系统**
6. **实时协作功能**

### 扩展指南

1. **添加新的子应用：**
- 在`main-app/src/views/`下创建新组件
- 更新路由配置
- 构建并测试

2. **添加新的API端点：**
- 在`app.js`中添加路由
- 实现处理器函数
- 添加相应的测试

3. **扩展配置选项：**
- 在`config/architecture.js`中添加配置
- 更新环境变量示例
- 添加默认值

## 联系支持

如果遇到问题或需要帮助，请：

1. 查看本文档的故障排查部分
2. 检查项目的GitHub Issues
3. 联系开发团队

---

*最后更新：2025-11-17*