# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

**FreqChip Web烧录工具** 是一个基于Web的芯片烧录解决方案，采用"云+本地"混合架构，通过内网穿透技术实现公网访问本地设备进行FreqChip芯片的远程烧录。

## 常用开发命令

### 本地开发
```bash
# 启动开发服务器
npm start
# 或
node server.js

# 检查端口占用
lsof -i :3000
```

### 测试和验证
```bash
# 本地访问测试
curl http://localhost:3000

# API状态检查
curl http://localhost:3000/api/status
```

### FRP服务管理
```bash
# 启动FRP客户端
sudo systemctl start frpc

# 查看FRP状态
sudo systemctl status frpc

# 查看FRP日志
sudo journalctl -u frpc -f
```

## 架构信息

### 网络架构流程
```
用户浏览器 → 阿里云ECS (Nginx + SSL + FRP Server) → 本地环境 (FRP Client + Web应用) → USB → FreqChip芯片
```

### 访问路径
- **ECS首页**: `https://www.gumpyang.com.cn`
- **烧录工具**: `https://www.gumpyang.com.cn/webserialburn` (通过Nginx反向代理)
- **本地开发**: `http://localhost:3000`

### 技术栈
- **前端**: HTML5/CSS3/JavaScript (计划集成Web Serial API)
- **后端**: Node.js (原生http模块，无框架依赖)
- **基础设施**: 阿里云ECS + Nginx + Let's Encrypt SSL + FRP内网穿透

### 项目结构
```
web_burn/
├── server.js              # Node.js HTTP服务器主文件
├── package.json           # 项目配置和依赖
├── public/
│   └── index.html        # 前端主页面
├── docs/                 # 部署和配置文档
│   ├── 01-ssl-certificate.md
│   ├── 02-nginx-config.md
│   ├── 03-frp-setup.md
│   ├── 04-deployment-architecture.md
│   └── 05-archlinux-dev-setup.md
├── README.md             # 项目详细说明
├── QUICKSTART.md         # 快速启动指南
└── AGENTS.md             # 协作开发规范
```

## API接口

### GET /
返回主页面 (public/index.html)

### GET /api/status
返回服务器状态JSON
```json
{
  "status": "ok",
  "message": "FreqChip Web Burn Tool is running",
  "timestamp": "2025-11-12T10:00:00.000Z"
}
```

## 开发规范

### Git提交规范
- **语言**: 使用中文进行提交
- **风格**: 遵循commitizen风格
- **文件过滤**: 不要提交生成的.o、.bin等二进制文件

### 代码规范
- **C语言**: log和printf输出必须使用英文，不要使用中文
- **Node.js**: 使用原生http模块，保持简洁架构

### 防火墙配置
```bash
# 如果启用防火墙，允许端口3000
sudo ufw allow 3000/tcp
```

## 项目状态

### 已实现功能
- 基础Web服务器 (server.js:8-32)
- 响应式前端界面
- 健康检查API (/api/status)
- 完整的部署文档和架构

### 待开发核心功能
- Web Serial API集成 (芯片通信)
- 文件上传功能 (固件文件)
- 芯片烧录逻辑实现
- 烧录进度实时显示
- 用户认证系统
- 烧录历史记录

## 部署注意事项

- 开发环境通常为Windows 11，生产环境为Linux (推荐Arch Linux)
- FRP配置文件：`frpc.toml` (本地客户端)
- Nginx站点配置：`/etc/nginx/sites-available/web-burn` (ECS服务器)
- SSL证书通过Let's Encrypt自动续期
- 生产环境需要配置串口权限和USB设备访问

## 故障排查

### 服务器无法启动
- 检查端口3000是否被占用：`lsof -i :3000`
- 确认Node.js版本兼容性 (需要18.x+)

### FRP连接问题
- 检查FRP客户端状态：`sudo systemctl status frpc`
- 查看FRP日志：`sudo journalctl -u frpc -f`
- 验证ECS防火墙和安全组配置

### 公网访问问题
- 确认Nginx反向代理配置正确
- 检查SSL证书有效性
- 验证域名DNS解析
- 本地 wsl 部署使用 ssh arch-wsl 由我来输入密码完成
- 部署到wsl2服务使用ssh命令，具体命令是 ssh -p 1022 gump@localhost
- 修改登录命令，使用 ssh -p 1022 arch-wsl 不需要登录密码
- 明确一点 frp 服务器的连接端口是 17080