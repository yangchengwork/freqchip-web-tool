# FreqChip Web烧录工具 - WSL2部署指南

本文档记录了通过FRP隧道将WSL2环境中的Vue3应用部署到公网HTTPS的完整步骤。

## 目录

- [架构概览](#架构概览)
- [环境要求](#环境要求)
- [部署步骤](#部署步骤)
  - [1. WSL2环境准备](#1-wsl2环境准备)
  - [2. Vue3项目部署](#2-vue3项目部署)
  - [3. FRP客户端配置](#3-frp客户端配置)
  - [4. ECS服务器配置](#4-ecs服务器配置)
  - [5. 验证部署](#5-验证部署)
- [故障排查](#故障排查)
- [常用命令](#常用命令)

---

## 架构概览

```
用户浏览器 → 阿里云ECS (Nginx + SSL + FRP Server) → WSL2 (FRP Client + Vue3) → USB → FreqChip芯片
```

**访问路径**：
- 开发环境：`http://localhost:3000/webserialburn/`
- 生产环境：`https://www.gumpyang.com.cn/webserialburn/`

**关键配置**：
- Vue3端口：`3000`
- FRP服务端口：`17080`
- FRP映射端口：`6001`
- Nginx HTTPS端口：`443`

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

### 2. Vue3项目部署

#### 2.1 从Windows复制Vue3项目到WSL2

```bash
# 在Windows PowerShell中执行
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download" arch-wsl:/home/gump/work/freqchip_sz/web_burn/

# 复制关键文件
scp -P 1022 "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download\package.json" arch-wsl:/home/gump/work/freqchip_sz/web_burn/.freq_uart_download/
scp -P 1022 "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download\vue.config.js" arch-wsl:/home/gump/work/freqchip_sz/web_burn/.freq_uart_download/
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download\src" arch-wsl:/home/gump/work/freqchip_sz/web_burn/.freq_uart_download/
scp -P 1022 -r "C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download\public" arch-wsl:/home/gump/work/freqchip_sz/web_burn/.freq_uart_download/
```

#### 2.2 配置Vue3项目

创建或更新 `vue.config.js`：

```javascript
const path = require('path')
const fs = require('fs')

// 检查证书文件是否存在
const certPath = path.resolve(__dirname, 'localhost.pem')
const keyPath = path.resolve(__dirname, 'localhost-key.pem')

let httpsConfig = true // 默认使用自签名证书

// 如果证书文件存在，则使用它们
if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  httpsConfig = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
  }
}

module.exports = {
  publicPath: process.env.NODE_ENV === 'production' ? '/webserialburn/' : '/',
  devServer: {
    https: false,
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: 'all',
    headers: {
      'Access-Control-Allow-Origin': '*'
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

#### 2.3 安装依赖并启动Vue3服务

```bash
# 在WSL2中执行
cd /home/gump/work/freqchip_sz/web_burn/.freq_uart_download

# 安装依赖
npm install

# 启动开发服务器（生产模式）
NODE_ENV=production nohup npm run serve -- --host 0.0.0.0 >/tmp/vue3.log 2>&1 </dev/null &

# 查看日志
tail -f /tmp/vue3.log
```

**预期输出**：
```
App running at:
  - Local:   http://localhost:3000/webserialburn/ 
  - Network: http://172.27.250.71:3000/webserialburn/

  App is served in production mode.
```

#### 2.4 验证Vue3服务

```bash
# 测试本地访问
curl -I http://localhost:3000/webserialburn/

# 应返回 HTTP/1.1 200 OK
```

---

### 3. FRP客户端配置

#### 3.1 创建FRP配置文件

创建 `~/frpc.toml`：

```toml
serverAddr = "www.gumpyang.com.cn"
serverPort = 17080

[[proxies]]
name = "wsl-sz-web"
type = "tcp"
localIP = "127.0.0.1"
localPort = 3000
remotePort = 6001
```

**注意**：
- 使用 `tcp` 模式而非 `http` 模式
- `localPort` 必须是 `3000`（Vue3服务端口）
- `remotePort` 必须是 `6001`（与ECS Nginx配置对应）

#### 3.2 启动FRP客户端

```bash
# 停止旧的FRP进程
pkill frpc

# 启动FRP客户端
nohup frpc -c ~/frpc.toml > ~/frpc.log 2>&1 &

# 查看日志
tail -f ~/frpc.log
```

**预期输出**：
```
[I] [client/service.go:317] login to server success, get run id [xxx]
[I] [proxy/proxy_manager.go:177] proxy added: [wsl-sz-web]
[I] [client/control.go:172] [wsl-sz-web] start proxy success
```

#### 3.3 验证FRP隧道

```bash
# 测试FRP映射的6001端口
curl -I http://www.gumpyang.com.cn:6001/webserialburn/

# 应返回 HTTP/1.1 200 OK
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

    # 烧录工具专用路径 - 反向代理到本地开发服务器
    location /webserialburn/ {
        # 代理到frp映射的本地端口，保留完整路径
        proxy_pass http://127.0.0.1:6001;
        
        # 关键：末尾不要有斜杠！否则会去除路径前缀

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

---

### 5. 验证部署

#### 5.1 完整链路测试

```bash
# 1. WSL2本地测试
curl -I http://localhost:3000/webserialburn/

# 2. FRP隧道测试
curl -I http://www.gumpyang.com.cn:6001/webserialburn/

# 3. HTTPS测试
curl -I https://www.gumpyang.com.cn/webserialburn/

# 4. 测试静态资源
curl -I https://www.gumpyang.com.cn/webserialburn/js/chunk-vendors.793f1c7a.js
curl -I https://www.gumpyang.com.cn/webserialburn/css/app.157cfb94.css
```

#### 5.2 浏览器访问

打开浏览器访问：
```
https://www.gumpyang.com.cn/webserialburn/
```

**预期结果**：
- 页面正常加载
- 无404错误
- Console无错误
- 可以看到 FreqChip 串口烧录工具界面

---

## 故障排查

### 问题1：页面显示 "Invalid Host header"

**原因**：Vue3开发服务器不允许该域名访问

**解决方案**：
在 `vue.config.js` 中添加：
```javascript
devServer: {
  allowedHosts: 'all',
  // ...
}
```

### 问题2：静态资源404错误

**症状**：
```
Failed to load resource: the server responded with a status of 404
https://www.gumpyang.com.cn/js/app.js
```

**原因**：`publicPath` 配置错误

**解决方案**：
确认 `vue.config.js` 中：
```javascript
publicPath: process.env.NODE_ENV === 'production' ? '/webserialburn/' : '/',
```

### 问题3：Nginx返回 "Cannot GET /"

**症状**：
```html
<pre>Cannot GET /</pre>
```

**原因**：`proxy_pass` 末尾有斜杠，去除了路径前缀

**解决方案**：
```nginx
# 错误配置
proxy_pass http://127.0.0.1:6001/;  ❌

# 正确配置
proxy_pass http://127.0.0.1:6001;   ✅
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

### 问题5：ECS无法访问127.0.0.1:6001

**原因**：FRP使用HTTP模式时，只监听公网IP

**解决方案**：
改用TCP模式（见 [3.1 创建FRP配置文件](#31-创建frp配置文件)）

### 问题6：MIME类型错误

**症状**：
```
Refused to execute script because its MIME type ('text/html') is not executable
```

**原因**：请求的JS/CSS文件返回了HTML（404页面）

**解决方案**：
检查静态资源路径是否正确，确认Nginx配置无误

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

### Vue3服务管理

```bash
# 启动Vue3开发服务器
cd /home/gump/work/freqchip_sz/web_burn/.freq_uart_download
NODE_ENV=production npm run serve -- --host 0.0.0.0

# 后台运行
NODE_ENV=production nohup npm run serve -- --host 0.0.0.0 >/tmp/vue3.log 2>&1 </dev/null &

# 停止Vue3服务
pkill -f vue-cli-service

# 查看日志
tail -f /tmp/vue3.log

# 查看进程
ps aux | grep vue-cli-service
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
# 测试WSL2本地
curl -I http://localhost:3000/webserialburn/

# 测试FRP隧道
curl -I http://www.gumpyang.com.cn:6001/webserialburn/

# 测试HTTPS
curl -I https://www.gumpyang.com.cn/webserialburn/

# 测试ECS本地6001端口
curl -I http://127.0.0.1:6001/webserialburn/

# 查看完整响应
curl -v https://www.gumpyang.com.cn/webserialburn/
```

---

## 关键配置文件位置

### Windows环境
- Vue3项目：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\.freq_uart_download`
- FRP配置：`C:\Users\gumpy\work\freqchip_sz\tools\projects\webtools_spec\web_burn\frp\frpc.toml`

### WSL2环境
- Vue3项目：`/home/gump/work/freqchip_sz/web_burn/.freq_uart_download`
- FRP配置：`~/frpc.toml`
- Vue3日志：`/tmp/vue3.log`
- FRP日志：`~/frpc.log`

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

## 更新日志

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
