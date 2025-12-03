# WSL2部署指南

本文档详细说明如何在WSL2环境中部署和管理 `.freq_uart_download` Vue应用。

## 📋 目录

- [环境准备](#环境准备)
- [部署步骤](#部署步骤)
- [服务管理](#服务管理)
- [常见问题](#常见问题)
- [更新流程](#更新流程)
- [调试技巧](#调试技巧)

## 🛠️ 环境准备

### 系统要求
- WSL2 (Windows Subsystem for Linux 2)
- Node.js 18.x 或更高版本
- npm 或 yarn 包管理器
- Python 3.x (可选，用于模拟API服务)

### 安装必要依赖

#### 1. 更新系统包
```bash
# 在WSL2中执行
sudo apt update && sudo apt upgrade -y
```

#### 2. 安装Node.js (如果未安装)
```bash
# 方法1: 使用NodeSource
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# 方法2: 使用nvm (推荐)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
source ~/.bashrc
nvm install 18
nvm use 18
```

#### 3. 安装yarn
```bash
npm install -g yarn
```

#### 4. 验证安装
```bash
node --version  # 应显示 v18.x或更高
npm --version   # 应显示9.x或更高
yarn --version   # 应显示1.22.22或更高
```

## 🚀 部署步骤

### 1. 进入项目目录
```bash
# 使用Windows路径访问WSL2挂载的目录
cd /mnt/c/Users/gumpy/work/freqchip_sz/tools/projects/webtools_spec/web_burn/.freq_uart_download

# 或者通过SSH连接到WSL2
ssh -p 1022 arch-wsl
cd /mnt/c/Users/gumpy/work/freqchip_sz/tools/projects/webtools_spec/web_burn/.freq_uart_download
```

### 2. 安装项目依赖
```bash
# 使用npm
npm install

# 或使用yarn
yarn install
```

### 3. 启动开发服务器
```bash
# 使用npm
npm run serve

# 或使用yarn
yarn serve

# 或直接使用npx
npx vue-cli-service serve --host 0.0.0.0 --port 8082
```

### 4. 验证部署
```bash
# 检查服务状态
curl http://172.27.250.71:8082

# 或在Windows浏览器中访问
# http://172.27.27.250.71:8082
```

## ⚙️ 配置说明

### vue.config.js 配置
```javascript
const path = require('path')
const fs = require('fs')

// 检查证书文件是否存在
const certPath = path.resolve(__dirname, 'localhost.pem')
const keyPath = path.resolve(__dirname, 'localhost-key.pem')

let httpsConfig = true
if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  httpsConfig = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
  }
}

module.exports = {
  devServer: {
    https: false, // 生产环境设为true
    host: '0.0.0.0', // 允许外部访问
    port: 8082,
    allowedHosts: 'all', // Vue CLI 5+
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        pathRewrite: { '^/api': '' }
      }
    }
  }
}
```

### 网络访问配置
- **本地访问**: `http://localhost:8082`
- **外部访问**: `http://172.27.250.71:8082` (WSL2 IP地址)
- **代理服务**: `/api/*` → `http://localhost:8000/*`

## 🔧 服务管理

### 启动服务

#### 方法1: 后台运行
```bash
# 使用npm
npm run serve &

# 使用yarn
yarn serve &

# 使用npx
npx vue-cli-service serve --host 0.0.0.0 --port 8082 &
```

#### 方法2: 使用tmux (推荐)
```bash
# 创建新会话
tmux new -s freq_uart_download

# 在tmux中启动服务
npm run serve

# 分离会话 (Ctrl+B, 然后按D)
tmux detach

# 重新连接会话
tmux attach -t freq_uart_download
```

#### 方法3: 使用nohup
```bash
nohup npm run serve > app.log 2>&1 &
echo $! > app.pid
```

### 停止服务

#### 查找进程
```bash
# 查找node进程
ps aux | grep vue-cli-service

# 或使用端口查找
lsof -i :8082
```

#### 停止服务
```bash
# 使用PID
kill <PID>

# 使用端口
kill -9 $(lsof -t -i:8082)

# 使用tmux
tmux kill-session -t freq_uart_download
```

### 重启服务
```bash
# 查找并停止现有进程
pkill -f vue-cli-service

# 重新启动
npm run serve
```

## 🔍 常见问题

### 问题1: 端口占用
```bash
# 检查端口占用
lsof -i :8082

# 杀死占用进程
kill -9 $(lsof -t -i:8082)
```

### 问题2: 依赖安装失败
```bash
# 清理npm缓存
npm cache clean --force

# 删除node_modules重新安装
rm -rf node_modules package-lock.json
npm install

# 或使用yarn
rm -rf node_modules yarn.lock
yarn install
```

### 问题3: 权限错误
```bash
# 检查目录权限
ls -la

# 修改权限
chmod -R 755 .
chown -R $USER:$USER .
```

### 问题4: WSL2网络访问问题
```bash
# 检查WSL2 IP
ip addr show eth0

# 测试网络连通性
ping 172.27.250.71

# 检查防火墙状态
sudo ufw status
```

### 问题5: 代理配置不生效
```bash
# 检查vue.config.js配置
cat vue.config.js | grep -A 10 proxy

# 验证后端服务
curl -v http://localhost:8000/

# 检查浏览器网络标签页
```

## 🔄 更新流程

### 1. 更新代码
```bash
# 方法1: Git更新
git pull origin main

# 方法2: 手动同步
# 从Windows复制最新代码到WSL2挂载目录
cp -r /mnt/c/source/* .
```

### 2. 更新依赖
```bash
# 检查package.json变化
git diff HEAD^1 package.json

# 更新依赖
npm update

# 或重新安装
rm -rf node_modules
npm install
```

### 3. 重启服务
```bash
# 停止现有服务
pkill -f vue-cli-service

# 清理编译缓存
rm -rf dist

# 重新启动
npm run serve
```

### 4. 验证更新
```bash
# 检查应用版本
curl http://172.27.250.71:8082

# 测试关键功能
curl -v http://172.27.250.71:8082/api/test
```

## 🛠️ 开发调试

### 1. 启用开发模式
```bash
# 设置环境变量
export NODE_ENV=development

# 启用热重载
npm run serve
```

### 2. 查看详细日志
```bash
# 增强日志输出
DEBUG=vue:* npm run serve
```

### 3. 使用Chrome DevTools
```bash
# 在Windows浏览器中打开开发者工具
# 访问: http://172.27.250.71:8082
# F12打开DevTools
```

### 4. 端口监控
```bash
# 监控端口变化
watch -n 1 'lsof -i :8082'

# 或使用netstat
netstat -tlnp | grep :8082
```

## 📝 配置文件模板

### .env文件 (环境变量)
```bash
# 开发环境配置
NODE_ENV=development
VUE_APP_API_BASE_URL=http://localhost:8000
VUE_APP_TITLE=FreqChip UART Download Tool

# 生产环境配置
# NODE_ENV=production
# VUE_APP_API_BASE_URL=https://api.example.com
```

### PM2配置 (进程管理)
```json
{
  "name": "freq-uart-download",
  "script": "npm run serve",
  "cwd": "/mnt/c/Users/gumpy/work/freqchip_sz/tools/projects/webtools_spec/web_burn/.freq_uart_download",
  "instances": 1,
  "autorestart": true,
  "max_restarts": 10,
  "env": {
    "NODE_ENV": "development"
  }
}
```

### Systemd服务配置
```ini
[Unit]
Description=FreqChip UART Download Tool
After=network.target

[Service]
Type=simple
User=gump
WorkingDirectory=/mnt/c/Users/gumpy/work/freqchip_sz/tools/projects/webtools_spec/web_burn/.freq_uart_download
ExecStart=/usr/bin/npm run serve
Restart=always
RestartSec=10
StandardOutput=append:/var/log/freq-uart-download.log
StandardError=append:/var/log/freq-uart-download-error.log

[Install]
WantedBy=multi-user.target
```

## 🔐 安全配置

### 1. 防火墙设置
```bash
# 允许端口访问
sudo ufw allow 8082/tcp
sudo ufw allow 8000/tcp

# 查看状态
sudo ufw status
```

### 2. SSL证书配置
```bash
# 生成自签名证书
openssl req -x509 -newkey rsa:2048 -keyout localhost-key.pem -out localhost.pem -days 365 -nodes

# 设置权限
chmod 600 localhost-key.pem
chmod 644 localhost.pem
```

### 3. 访问控制
```javascript
// vue.config.js
module.exports = {
  devServer: {
    allowedHosts: ['localhost', '172.27.250.71'], // 限制访问主机
    host: '0.0.0.0',
    port: 8082
  }
}
```

## 📊 性能优化

### 1. 内存优化
```bash
# 限制Node.js内存使用
export NODE_OPTIONS="--max-old-space-size=4096"

# 使用PM2集群模式
pm2 start ecosystem.config.js --env production
```

### 2. 编译优化
```javascript
// vue.config.js
module.exports = {
  configureWebpack: {
    optimization: {
      splitChunks: {
        chunks: 'all',
        cacheGroups: {
          vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendors',
          chunks: 'all',
        }
      }
    }
  }
}
```

### 3. 缓存配置
```bash
# 启用持久化缓存
npm run build --report
```

## 📋 监控检查清单

### 部署前检查
- [ ] Node.js版本 ≥ 18.x
- [ ] npm/yarn安装正常
- [ ] 端口8082未被占用
- [ ] WSL2网络连接正常
- [ ] 依赖安装完成

### 运行时监控
- [ ] 服务正常运行 (HTTP 200)
- [ ] 无严重错误日志
- [ ] 内存使用率正常 (< 80%)
- [ ] 响应时间正常 (< 2s)
- [ ] 磀查代理配置

### 故障排查
- [ ] 检查服务进程状态
- [ ] 查看错误日志
- [ ] 验证网络连通性
- [ ] 检查配置文件
- [ ] 测试API连接

---

## 📞 技术支持

如遇到部署问题，请提供以下信息：
1. 错误信息和堆栈跟踪
2. 系统环境信息
3. 配置文件内容
4. 网络连接状态
5. 已尝试的解决步骤

## 🔄 版本历史

- **v1.0.0** - 初始WSL2部署指南
- **v1.1.0** - 添加代理配置和调试技巧
- **v1.2.0** - 更新依赖管理和性能优化