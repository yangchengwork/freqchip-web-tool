# FreqChip Web烧录工具 - 快速部署指南

## 📋 概述

本指南旨在15分钟内完成FreqChip Web烧录工具的基础部署，包含完整的检查清单和验证步骤。

## 🎯 适用场景

- **开发环境快速搭建**
- **生产环境紧急部署**
- **演示环境部署**
- **功能测试环境**

## ⚡ 快速部署流程

### 阶段1: 环境检查 (5分钟)

#### [ ] 系统要求检查

```bash
# 检查操作系统
cat /etc/os-release

# 检查Node.js版本 (需要18.x+)
node --version

# 检查npm版本
npm --version

# 检查可用内存 (需要至少2GB)
free -h

# 检查磁盘空间 (需要至少5GB)
df -h

# 检查网络连通性
ping -c 4 8.8.8.8
```

#### [ ] 端口可用性检查

```bash
# 检查3000端口是否被占用
lsof -i :3000 || netstat -tlnp | grep :3000

# 检查80端口权限
sudo lsof -i :80

# 检查443端口权限
sudo lsof -i :443
```

### 阶段2: 项目部署 (7分钟)

#### [ ] 代码部署

```bash
# 克隆项目代码
git clone <repository-url> web_burn
cd web_burn

# 安装依赖
npm install

# 安装Vue3微前端依赖
cd main-app
npm install
cd ..

# 复制环境配置文件
cp .env.example .env.production
```

#### [ ] 环境配置

```bash
# 编辑生产环境配置
nano .env.production
```

**必需配置项**:
```env
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
ARCHITECTURE_MODE=vue3
```

#### [ ] 启动服务

```bash
# 方式1: 直接启动
npm start

# 方式2: PM2进程管理
npm install -g pm2
pm2 start app.js --name freqchip-web-burn

# 方式3: 系统服务
sudo cp scripts/freqchip-web-burn.service /etc/systemd/system/
sudo systemctl enable freqchip-web-burn
sudo systemctl start freqchip-web-burn
```

### 阶段3: 验证测试 (3分钟)

#### [ ] 服务健康检查

```bash
# 本地健康检查
curl -f http://localhost:3000/health || echo "❌ 健康检查失败"

# API状态检查
curl -f http://localhost:3000/api/status || echo "❌ API状态异常"

# 端口监听检查
netstat -tlnp | grep :3000 || echo "❌ 端口未监听"
```

#### [ ] 功能验证

```bash
# 主页访问测试
curl -I http://localhost:3000 | grep "200 OK" || echo "❌ 主页访问失败"

# 静态资源检查
curl -I http://localhost:3000/favicon.ico | grep "200 OK" || echo "❌ 静态资源异常"
```

## 🚀 一键部署脚本

### Linux/macOS快速部署

```bash
#!/bin/bash
# 一键部署脚本 - quick-deploy.sh

set -e

echo "🚀 FreqChip Web烧录工具快速部署开始..."

# 环境检查
echo "📋 检查系统环境..."
node --version || { echo "❌ 请先安装Node.js 18+"; exit 1; }
npm --version || { echo "❌ 请先安装npm"; exit 1; }

# 端口检查
if lsof -i :3000 > /dev/null 2>&1; then
    echo "❌ 端口3000已被占用，请检查"
    exit 1
fi

# 部署项目
echo "📦 部署项目代码..."
npm install
cd main-app && npm install && cd ..

# 配置环境
echo "⚙️ 配置环境..."
cp .env.example .env.production
sed -i 's/development/production/g' .env.production

# 启动服务
echo "🎯 启动服务..."
pm2 delete freqchip-web-burn 2>/dev/null || true
pm2 start app.js --name freqchip-web-burn

# 验证部署
echo "✅ 验证部署..."
sleep 3
if curl -f http://localhost:3000/health > /dev/null 2>&1; then
    echo "🎉 部署成功！访问地址: http://localhost:3000"
    echo "📊 PM2状态: pm2 status"
    echo "📝 查看日志: pm2 logs freqchip-web-burn"
else
    echo "❌ 部署失败，请检查日志"
    pm2 logs freqchip-web-burn --lines 20
    exit 1
fi
```

### Windows快速部署

```batch
@echo off
REM 一键部署脚本 - quick-deploy.bat

echo 🚀 FreqChip Web烧录工具快速部署开始...

REM 环境检查
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ 请先安装Node.js 18+
    pause
    exit /b 1
)

npm --version >nul 2>&1
if errorlevel 1 (
    echo ❌ 请先安装npm
    pause
    exit /b 1
)

REM 部署项目
echo 📦 部署项目代码...
npm install
cd main-app
npm install
cd ..

REM 配置环境
echo ⚙️ 配置环境...
copy .env.example .env.production

REM 启动服务
echo 🎯 启动服务...
start /B node app.js

REM 验证部署
echo ✅ 验证部署...
timeout /t 5 /nobreak >nul
curl -f http://localhost:3000/health >nul 2>&1
if errorlevel 1 (
    echo ❌ 部署失败，请检查错误信息
    pause
    exit /b 1
) else (
    echo 🎉 部署成功！访问地址: http://localhost:3000
    pause
)
```

## 🔧 常见问题快速解决

### 问题1: 端口被占用

```bash
# 查找占用进程
lsof -i :3000

# 终止进程
kill -9 <PID>

# 或修改端口
export PORT=3001
npm start
```

### 问题2: Node.js版本不兼容

```bash
# 使用nvm管理Node.js版本
nvm install 18
nvm use 18
nvm alias default 18
```

### 问题3: 依赖安装失败

```bash
# 清理npm缓存
npm cache clean --force

# 删除node_modules重新安装
rm -rf node_modules package-lock.json
npm install
```

### 问题4: 权限问题

```bash
# Linux下修复权限
sudo chown -R $USER:$USER .
chmod -R 755 .

# Windows下以管理员身份运行PowerShell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

## 📊 部署状态检查清单

- [ ] 系统环境满足要求 (Node.js 18+, npm)
- [ ] 端口3000可用
- [ ] 项目代码部署完成
- [ ] 依赖安装成功
- [ ] 环境配置正确
- [ ] 服务启动成功
- [ ] 健康检查通过
- [ ] 主页访问正常
- [ ] API响应正常

## 🎯 下一步

部署完成后，建议：

1. **阅读详细技术规范**: `docs/08-deployment-spec.md`
2. **配置生产环境**: 设置SSL、反向代理、监控等
3. **安全加固**: 防火墙、访问控制、日志审计
4. **备份配置**: 数据备份和恢复方案

## 🆘 获取帮助

- **技术文档**: 查看 `docs/` 目录下的详细文档
- **故障排查**: 参考 `docs/08-deployment-spec.md` 中的故障排查章节
- **日志分析**: 查看 `logs/` 目录下的运行日志
- **社区支持**: 提交Issue到项目仓库

---

**⏱️ 预期部署时间**: 15分钟
**🎯 成功率**: 95%+ (在环境满足要求的情况下)
**📞 技术支持**: 如遇问题请查看详细技术规范文档