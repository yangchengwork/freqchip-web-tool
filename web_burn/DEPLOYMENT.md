# FreqChip Web烧录工具 - 微前端架构部署指南

> **重要提示**: 本文档已更新以反映当前的微前端架构。如需了解与之前版本的差异，请参考 [部署差异对比分析](./DEPLOYMENT-DIFFERENCE-ANALYSIS.md)。

本文档记录了通过FRP隧道将WSL2环境中的微前端应用（Vue3主应用 + Vue2烧录工具）部署到公网HTTPS的完整步骤。

## 目录

- [架构概览](#架构概览)
- [环境要求](#环境要求)
- [部署步骤](#部署步骤)
  - [1. WSL2环境准备](#1-wsl2环境准备)
  - [2. 微前端应用部署](#2-微前端应用部署)
  - [3. FRP客户端配置](#3-frp客户端配置)
  - [4. ECS服务器配置](#4-ecs服务器配置)
  - [5. 验证部署](#5-验证部署)
- [一键部署脚本](#一键部署脚本)
- [故障排查](#故障排查)
- [常用命令](#常用命令)

---

## 架构概览

### 微前端架构流程
```
用户浏览器 → 阿里云ECS (Nginx + SSL + FRP Server) → WSL2 (FRP Client + Vue3主应用) → iframe → Vue2烧录工具 → USB → FreqChip芯片
```

### 应用组成
- **Vue3主应用**: 负责UI框架、导航和用户管理 (端口3000)
- **Vue2烧录工具**: 负责串口通信和芯片烧录 (端口8082)
- **集成方式**: 通过iframe实现应用间通信

**访问路径**：
- 开发环境：
  - Vue3主应用：`http://localhost:3000`
  - 烧录工具：`http://localhost:8082`
  - 集成界面：`http://localhost:3000/webserialburn/devburntools`
- 生产环境：
  - 直接访问：`https://www.gumpyang.com.cn/webserialburn/`
  - 主应用集成：`https://www.gumpyang.com.cn/webserialburn/devburntools`

**关键配置**：
- Vue3主应用端口：`3000`
- 烧录工具端口：`8082`
- FRP服务端口：`17080`
- FRP映射端口：`6001` (主应用) + `6002` (烧录工具)
- Nginx HTTPS端口：`443`

### 端口映射表
| 应用 | 本地端口 | 外网端口 | 用途 |
|------|----------|----------|------|
| Vue3主应用 | 3000 | 6001 | 主界面和导航 |
| 烧录工具 | 8082 | 6002 | 芯片烧录功能 |

---

## 环境要求

### WSL2环境
- 操作系统：Arch Linux
- Node.js：v18.x+
- NPM：v8.x+
- FRP客户端：v0.65.0+

### ECS服务器
- 操作系统：Linux (推荐Ubuntu/Debian)
- Nginx：v1.22.1+
- FRP服务端：v0.65.0+
- SSL证书：Let's Encrypt

### 本地开发环境
- Windows 11
- WSL2 已启用
- SSH免密登录配置（推荐）

---

## 部署步骤

### 1. WSL2环境准备

#### 1.1 连接到WSL2

```bash
# 使用SSH连接（推荐）
ssh -p 1022 arch-wsl

# 或使用WSL命令
wsl -d Arch -u gump
```

#### 1.2 创建项目目录

```bash
mkdir -p ~/work/freqchip_sz/web_burn
cd ~/work/freqchip_sz/web_burn
```

---

### 2. 微前端应用部署

#### 2.1 项目结构复制

```bash
# 在Windows PowerShell中执行
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\main-app" arch-wsl:/home/gump/work/freqchip_sz/web_burn/
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download" arch-wsl:/home/gump/work/freqchip_sz/web_burn/
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\frp" arch-wsl:/home/gump/work/freqchip_sz/web_burn/
scp -P 1022 "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\deploy.sh" arch-wsl:/home/gump/work/freqchip_sz/web_burn/
```

#### 2.2 Vue3主应用配置

主应用使用Vite构建，配置文件 (`main-app/vite.config.ts`)：

```typescript
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  base: '/webserialburn/',  // 关键配置：设置基础路径
  server: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    cors: true,
    allowedHosts: ['www.gumpyang.com.cn', 'gumpyang.com.cn', 'localhost', '127.0.0.1'],
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    },
    origin: 'https://www.gumpyang.com.cn',
    hmr: false,  // 禁用HMR以避免FRP隧道下的WebSocket问题
    watch: null,  // 禁用watch以避免FRP隧道下的文件监听问题
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vue: ['vue', 'vue-router', 'pinia'],
          elementPlus: ['element-plus'],
          utils: ['axios']
        }
      }
    }
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    cors: true,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  }
})
```

**关键配置说明**：
- `base: '/webserialburn/'` - **必须配置**，否则静态资源路径会缺少前缀导致404
- `hmr: false` - 禁用热模块替换，避免FRP隧道下WebSocket连接问题
- `preview` 配置用于生产环境预览

#### 2.3 烧录工具配置

烧录工具配置文件 (`.freq_uart_download/vue.config.js`)：

```javascript
const path = require('path')
const fs = require('fs')

module.exports = {
  publicPath: process.env.NODE_ENV === 'production' ? '/webserialburn/' : '/',
  devServer: {
    https: false,
    host: '0.0.0.0',
    port: 8082,  // 重要：使用8082端口避免冲突
    allowedHosts: 'all',
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        pathRewrite: { '^/api': '' },
        onError: (err, req, res) => {
          console.error('Proxy error:', err);
        }
      }
    }
  }
}
```

烧录工具package.json更新 (`.freq_uart_download/package.json`)：

```json
"scripts": {
  "serve": "vue-cli-service serve --port 8082",
  "serve:https": "vue-cli-service serve --https --port 8082",
  "serve:3000": "vue-cli-service serve --port 3000",
  "build": "vue-cli-service build",
  "lint": "vue-cli-service lint",
  "test:unit": "jest"
}
```

#### 2.4 安装依赖

```bash
# 在WSL2中执行
cd /home/gump/work/freqchip_sz/web_burn

# 安装主应用依赖
cd main-app
npm install

# 安装烧录工具依赖
cd ../.freq_uart_download
npm install
```

#### 2.5 构建和启动服务

**主应用（使用Vite构建）**：

```bash
# 在WSL2中执行
cd /home/gump/work/freqchip_sz/web_burn/main-app

# 构建生产版本
npm run build

# 启动预览服务（生产模式）
nohup npm run preview -- --host 0.0.0.0 --port 3000 > /tmp/main-app.log 2>&1 &

# 查看日志
tail -f /tmp/main-app.log
```

**预期输出**：
```
➜  Local:   http://localhost:3000/webserialburn/
➜  Network: http://172.27.250.71:3000/webserialburn/

App is served in production mode.
```

**烧录工具（Vue CLI）**：

```bash
# 启动烧录工具 (8082端口)
cd /home/gump/work/freqchip_sz/web_burn/.freq_uart_download
NODE_ENV=production nohup npm run serve > /tmp/burn-tools.log 2>&1 &

# 查看日志
tail -f /tmp/burn-tools.log
```

**预期输出**：
```
App running at:
  - Local:   http://localhost:8082/
  - Network: http://172.27.250.71:8082/
```

#### 2.6 验证服务

```bash
# 测试主应用
curl -I http://localhost:3000/webserialburn/

# 测试静态资源
curl -I http://localhost:3000/webserialburn/assets/index-4IWqj3AX.js

# 测试烧录工具（如果单独部署）
curl -I http://localhost:8082/
```

所有服务都应返回 HTTP/1.1 200 OK。

**重要提示**：
- 主应用必须先执行 `npm run build` 构建，再用 `npm run preview` 预览
- 访问路径必须包含 `/webserialburn/` 前缀
- 静态资源路径会自动包含 `/webserialburn/assets/` 前缀

---

### 3. FRP客户端配置

#### 3.1 创建FRP配置文件

创建 `~/frpc.toml`（或更新现有配置）：

```toml
serverAddr = "www.gumpyang.com.cn"
serverPort = 17080

# Vue3主应用代理 (端口3000 -> 外网6001)
[[proxies]]
name = "wsl-sz-web-main"
type = "tcp"
localIP = "127.0.0.1"
localPort = 3000
remotePort = 6001

# 烧录工具代理 (端口8082 -> 外网6002)
[[proxies]]
name = "wsl-sz-web-tools"
type = "tcp"
localIP = "127.0.0.1"
localPort = 8082
remotePort = 6002
```

**重要说明**：
- 使用 `tcp` 模式确保稳定的内网穿透
- 需要两个代理配置分别映射3000和8082端口
- `remotePort` 6001和6002需要与ECS Nginx配置对应

#### 3.2 启动FRP客户端

```bash
# 停止旧的FRP进程
pkill frpc

# 启动FRP客户端（在项目根目录）
cd /home/gump/work/freqchip_sz/web_burn
nohup frpc -c frp/frpc.toml > logs/frp-client.log 2>&1 &

# 查看日志
tail -f logs/frp-client.log
```

**预期输出**：
```
[I] [client/service.go:317] login to server success, get run id [xxx]
[I] [proxy/proxy_manager.go:177] proxy added: [wsl-sz-web-main]
[I] [proxy/proxy_manager.go:177] proxy added: [wsl-sz-web-tools]
[I] [client/control.go:172] [wsl-sz-web-main] start proxy success
[I] [client/control.go:172] [wsl-sz-web-tools] start proxy success
```

#### 3.3 验证FRP隧道

```bash
# 测试主应用FRP映射
curl -I http://www.gumpyang.com.cn:6001

# 测试烧录工具FRP映射
curl -I http://www.gumpyang.com.cn:6002

# 两个端口都应返回 HTTP/1.1 200 OK
```

---

### 4. ECS服务器配置

#### 4.1 FRP服务端配置

确认 `/etc/frp/frps.toml` 配置：

```toml
bindPort = 17080
vhostHTTPPort = 6001
```

重启FRP服务端：

```bash
sudo systemctl restart frps
sudo systemctl status frps
```

#### 4.2 Nginx配置

编辑 `/etc/nginx/sites-available/web-burn`：

```nginx
# HTTP重定向到HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name gumpyang.com.cn www.gumpyang.com.cn;

    # Let's Encrypt验证路径
    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    # 其他请求重定向到HTTPS
    location / {
        return 301 https://$server_name$request_uri;
    }
}

# HTTPS服务器
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name gumpyang.com.cn www.gumpyang.com.cn;

    # SSL证书配置
    ssl_certificate /etc/letsencrypt/live/gumpyang.com.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gumpyang.com.cn/privkey.pem;

    # SSL安全配置
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # 日志
    access_log /var/log/nginx/web-burn-access.log;
    error_log /var/log/nginx/web-burn-error.log;

    # 处理无末尾斜杠的请求（重定向到带斜杠版本）
    location = /webserialburn {
        return 301 /webserialburn/;
    }

    # 烧录工具专用路径 - 反向代理到本地开发服务器
    location /webserialburn/ {
        # 代理到frp映射的本地端口，保留完整路径
        proxy_pass http://127.0.0.1:6001;
        
        # 关键配置说明：
        # 1. proxy_pass末尾不要有斜杠！否则会去除路径前缀
        # 2. 禁用自动重定向，避免Vite的重定向与Nginx冲突
        proxy_redirect off;

        # 请求头配置
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port $server_port;

        # WebSocket支持(芯片烧录可能需要实时通信)
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # 超时配置(烧录可能耗时较长)
        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
        proxy_read_timeout 300s;

        # 缓冲配置
        proxy_buffering off;
        proxy_request_buffering off;
    }

    # 根路径由ECS本地处理(其他应用)
    location / {
        root /var/www/html;
        index index.html index.htm;
        try_files $uri $uri/ =404;
    }

    # 禁止访问隐藏文件
    location ~ /\. {
        deny all;
    }
}
```

**关键配置说明**：
- `proxy_pass http://127.0.0.1:6001;` - **末尾不要有斜杠**
- 如果有斜杠 `/`，Nginx会去除 `/webserialburn/` 前缀
- 无斜杠时，完整路径会被保留并转发
- `proxy_redirect off;` - **必须添加**，禁用Nginx的自动重定向功能，避免与Vite的重定向机制冲突
- `location = /webserialburn` - 处理无末尾斜杠的请求，强制重定向到 `/webserialburn/`

#### 4.3 重新加载Nginx

```bash
# 测试配置
sudo nginx -t

# 重新加载
sudo systemctl reload nginx

# 查看状态
sudo systemctl status nginx
```

#### 4.4 验证ECS本地访问

```bash
# 测试本地6001端口
curl -I http://127.0.0.1:6001/webserialburn/

# 应返回 HTTP/1.1 200 OK
```

## 一键部署脚本

### 使用自动化脚本部署

推荐使用项目提供的 `deploy.sh` 脚本进行一键部署：

```bash
# 在WSL2中执行
cd /home/gump/work/freqchip_sz/web_burn
chmod +x deploy.sh
./deploy.sh
```

**脚本功能**：
- ✅ 验证配置文件一致性
- ✅ 检查端口可用性(3000, 8082)
- ✅ 停止现有服务避免冲突
- ✅ 按序启动烧录工具(8082端口)
- ✅ 启动Vue3主应用(3000端口)
- ✅ 启动FRP客户端
- ✅ 验证所有服务状态
- ✅ 显示服务信息和访问地址

**预期输出**：
```
🚀 FreqChip Web烧录工具启动脚本
================================
[INFO] ✓ 烧录工具端口配置正确 (8082)
[INFO] ✓ 烧录工具package.json脚本配置正确
[INFO] ✓ FRP配置包含8082端口映射
[INFO] 配置验证通过！
[STEP] 启动Vue3主应用 (端口: 3000)...
[STEP] 启动烧录工具 (端口: 8082)...
[STEP] 启动FRP客户端...
[INFO] ✓ Vue3主应用 (端口: 3000) - 运行正常
[INFO] ✓ 烧录工具 (端口: 8082) - 运行正常
🎉 启动完成! 所有服务运行正常。
```

---

### 5. 验证部署

#### 5.1 完整链路测试

```bash
# 1. WSL2本地测试 - 主应用
curl -I http://localhost:3000/webserialburn/

# 2. 测试静态资源（注意：文件名会根据构建变化）
curl -I http://localhost:3000/webserialburn/assets/index-4IWqj3AX.js

# 3. FRP隧道测试
curl -I http://www.gumpyang.com.cn:6001/webserialburn/

# 4. HTTPS测试
curl -I https://www.gumpyang.com.cn/webserialburn/

# 5. 测试HTTPS静态资源
curl -I https://www.gumpyang.com.cn/webserialburn/assets/index-4IWqj3AX.js
curl -I https://www.gumpyang.com.cn/webserialburn/assets/index-D1gaitFJ.css
```

#### 5.2 浏览器访问

打开浏览器访问：
```
https://www.gumpyang.com.cn/webserialburn/
```

**预期结果**：
- 页面正常加载，显示富芮坤串口烧录工具界面
- 微前端iframe正常加载
- 无404错误
- Console无跨域错误
- 可以进行芯片型号选择、串口申请等操作

#### 5.3 功能验证

在浏览器中验证以下功能：
- ✅ 芯片型号选择下拉框
- ✅ 烧录选项（烧录固件、自动重启、擦除长度）
- ✅ 文件上传功能
- ✅ 串口申请和选择
- ✅ 串口打开和关闭
- ✅ 多语言切换（中文/English）

---

## 故障排查

### 问题1：静态资源404错误

**症状**：
```
Failed to load resource: the server responded with a status of 404
https://www.gumpyang.com.cn/assets/index-xxx.js
```

**原因**：Vite配置中缺少 `base: '/webserialburn/'`

**解决方案**：
1. 编辑 `main-app/vite.config.ts`
2. 添加 `base: '/webserialburn/'` 配置
3. 重新构建：`npm run build`
4. 重启预览服务：`npm run preview -- --host 0.0.0.0 --port 3000`

### 问题2：Nginx 302无限重定向循环

**症状**：
```
HTTP/1.1 302 Found
Location: /webserialburn/
（循环50次后超时）
```

**原因**：Nginx配置缺少 `proxy_redirect off;`

**解决方案**：
编辑 `/etc/nginx/sites-available/web-burn`，在 `location /webserialburn/` 块中添加：
```nginx
proxy_redirect off;
```

然后重新加载Nginx：
```bash
sudo nginx -t
sudo systemctl reload nginx
```

### 问题3：端口冲突错误

**症状**：
```
Error: listen EADDRINUSE :::3000
```

**原因**：端口已被占用

**解决方案**：
```bash
# 停止占用端口的进程
pkill -f vite
pkill -f vue-cli-service

# 检查端口状态
lsof -i :3000
```

### 问题4：FRP连接失败

**检查步骤**：

1. 查看FRP客户端日志：
```bash
tail -f ~/frpc.log
```

2. 检查FRP进程：
```bash
ps aux | grep frpc
```

3. 重启FRP客户端：
```bash
pkill frpc
nohup frpc -c ~/frpc.toml > ~/frpc.log 2>&1 &
```

### 问题5：Vite构建后路径错误

**症状**：
HTML中的资源路径缺少 `/webserialburn/` 前缀

**原因**：未设置 `base` 选项或使用了开发模式

**解决方案**：
1. 确认 `vite.config.ts` 中有 `base: '/webserialburn/'`
2. 必须先构建再预览：
```bash
npm run build
npm run preview -- --host 0.0.0.0 --port 3000
```
3. 不要使用 `npm run dev`，开发模式不包含base路径

### 问题5：静态资源404错误

**症状**：
```
Failed to load resource: the server responded with a status of 404
https://www.gumpyang.com.cn/js/app.js
```

**原因**：publicPath配置错误或Nginx代理问题

**解决方案**：
1. 确认烧录工具的publicPath配置：
```javascript
publicPath: process.env.NODE_ENV === 'production' ? '/webserialburn/' : '/'
```

2. 检查Nginx代理配置是否正确保留路径前缀

### 问题6：配置不一致错误

**症状**：
- deploy.sh提示配置验证失败
- 服务启动顺序错误

**解决方案**：
1. 运行配置检查：
```bash
./deploy.sh  # 会自动验证配置
```

2. 手动验证关键配置：
```bash
# 检查端口配置
grep -n "port:" .freq_uart_download/vue.config.js
grep -n "serve.*8082" .freq_uart_download/package.json
grep -n "localPort.*8082" frp/frpc.toml
```

3. 参考[配置修复指南](./CONFIGURATION-FIX-GUIDE.md)进行详细修复

---

## 常用命令

### WSL2管理

```bash
# 连接WSL2
ssh -p 1022 arch-wsl

# 或使用wsl命令
wsl -d Arch -u gump

# 查看WSL2分发版
wsl --list --verbose

# 停止WSL2
wsl --shutdown
```

### 微前端服务管理

```bash
# 一键启动所有服务
cd /home/gump/work/freqchip_sz/web_burn
./deploy.sh

# 手动启动烧录工具 (8082端口)
cd /home/gump/work/freqchip_sz/web_burn/.freq_uart_download
NODE_ENV=production nohup npm run serve > /tmp/burn-tools.log 2>&1 &

# 手动启动Vue3主应用 (3000端口)
cd /home/gump/work/freqchip_sz/web_burn/main-app
nohup npm run dev > /tmp/main-app.log 2>&1 &

# 停止所有服务
pkill -f 'vue-cli-service|vite.*dev|node.*serve|frpc'

# 查看日志
tail -f /tmp/burn-tools.log    # 烧录工具日志
tail -f /tmp/main-app.log      # 主应用日志
tail -f logs/frp-client.log    # FRP客户端日志

# 查看进程
ps aux | grep -E "(vue-cli-service|vite|frpc)"
```

### FRP管理

```bash
# 启动FRP客户端
nohup frpc -c ~/frpc.toml > ~/frpc.log 2>&1 &

# 停止FRP客户端
pkill frpc

# 查看日志
tail -f ~/frpc.log

# 查看进程
ps aux | grep frpc
```

### Nginx管理（ECS服务器）

```bash
# 测试配置
sudo nginx -t

# 重新加载配置
sudo systemctl reload nginx

# 重启Nginx
sudo systemctl restart nginx

# 查看状态
sudo systemctl status nginx

# 查看日志
sudo tail -f /var/log/nginx/web-burn-access.log
sudo tail -f /var/log/nginx/web-burn-error.log
```

### 测试命令

```bash
# 测试微前端本地服务
curl -I http://localhost:3000      # Vue3主应用
curl -I http://localhost:8082      # 烧录工具
curl -I http://localhost:3000/webserialburn/devburntools  # 集成界面

# 测试FRP隧道 (两个端口)
curl -I http://www.gumpyang.com.cn:6001    # 主应用外网访问
curl -I http://www.gumpyang.com.cn:6002    # 烧录工具外网访问

# 测试HTTPS最终访问
curl -I https://www.gumpyang.com.cn/webserialburn/

# 测试ECS本地端口
curl -I http://127.0.0.1:6001
curl -I http://127.0.0.1:6002

# 查看完整响应
curl -v https://www.gumpyang.com.cn/webserialburn/

# 验证端口占用
netstat -tlnp | grep -E ':(3000|8082)'
```

---

## 关键配置文件位置

### Windows环境
- Vue3主应用：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\main-app`
- 烧录工具：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download`
- FRP配置：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\frp\frpc.toml`
- 部署脚本：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\deploy.sh`

### WSL2环境
- Vue3主应用：`/home/gump/work/freqchip_sz/web_burn/main-app`
- 烧录工具：`/home/gump/work/freqchip_sz/web_burn/.freq_uart_download`
- FRP配置：`/home/gump/work/freqchip_sz/web_burn/frp/frpc.toml`
- 主应用日志：`/tmp/main-app.log`
- 烧录工具日志：`/tmp/burn-tools.log`
- FRP日志：`/home/gump/work/freqchip_sz/web_burn/logs/frp-client.log`
- 统一日志：`/home/gump/work/freqchip_sz/web_burn/logs/`

### ECS服务器
- Nginx配置：`/etc/nginx/sites-available/web-burn`
- FRP配置：`/etc/frp/frps.toml`
- SSL证书：`/etc/letsencrypt/live/gumpyang.com.cn/`
- Nginx日志：`/var/log/nginx/web-burn-*.log`

---

## 部署检查清单

部署完成后，请按以下清单验证：

- [ ] WSL2可以正常连接
- [ ] Vue3服务在3000端口运行
- [ ] 本地访问 `http://localhost:3000/webserialburn/` 返回200
- [ ] FRP客户端成功连接到服务器
- [ ] FRP隧道 `http://www.gumpyang.com.cn:6001/webserialburn/` 可访问
- [ ] ECS本地 `http://127.0.0.1:6001/webserialburn/` 可访问
- [ ] Nginx配置正确，测试通过
- [ ] HTTPS访问 `https://www.gumpyang.com.cn/webserialburn/` 正常
- [ ] 静态资源（JS/CSS）加载正常
- [ ] 浏览器Console无错误
- [ ] 页面功能正常

---

## 部署检查清单

部署完成后，请按以下清单验证：

- [ ] WSL2可以正常连接
- [ ] Vue3主应用在3000端口运行
- [ ] 烧录工具在8082端口运行
- [ ] 本地访问 `http://localhost:3000` 返回200
- [ ] 本地访问 `http://localhost:8082` 返回200
- [ ] FRP客户端成功连接到服务器
- [ ] FRP隧道 `http://www.gumpyang.com.cn:6001` 可访问
- [ ] FRP隧道 `http://www.gumpyang.com.cn:6002` 可访问
- [ ] ECS本地 `http://127.0.0.1:6001` 可访问
- [ ] ECS本地 `http://127.0.0.1:6002` 可访问
- [ ] Nginx配置正确，测试通过
- [ ] HTTPS访问 `https://www.gumpyang.com.cn/webserialburn/` 正常
- [ ] 静态资源（JS/CSS）加载正常
- [ ] 浏览器Console无错误
- [ ] 烧录工具功能页面正常
- [ ] iframe加载无跨域错误

## 相关文档

- [部署差异对比分析](./DEPLOYMENT-DIFFERENCE-ANALYSIS.md) - 了解与之前版本的差异
- [配置修复指南](./CONFIGURATION-FIX-GUIDE.md) - 详细的配置修复步骤
- [微前端架构说明](./MICROFRONTEND-ARCHITECTURE.md) - 微前端架构详细说明
- [微前端架构文档](./MICROFRONTEND-ARCHITECTURE.md) - 了解架构设计

## 更新日志

### 2025-12-03 (重大更新)
- 🔄 更新为微前端架构部署指南
- ✅ 修复端口配置冲突问题 (3000 vs 8082)
- ✅ 增强FRP配置支持双端口映射
- ✅ 完善deploy.sh脚本配置验证
- 📝 新增部署差异对比分析文档
- 📝 新增配置修复指南
- 📝 新增微前端架构说明文档
- 🐛 修复CORS跨域配置问题
- 🚀 添加一键部署脚本说明

### 2025-12-01
- 初始版本
- 完成FRP TCP模式部署
- 完成Vue3生产模式配置
- 完成Nginx反向代理配置
- 解决路径前缀问题

---

## 联系方式

- 项目仓库：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn`
- ECS服务器：`www.gumpyang.com.cn`
- 部署环境：Windows 11 + WSL2 (Arch Linux)