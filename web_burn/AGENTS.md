# AGENTS.md

This file provides guidance to CodeBuddy Code when working with code in this repository.

## 项目概述

这是一个用于FreqChip芯片的Web烧录工具项目，采用"云+本地"混合架构，通过内网穿透技术实现公网访问本地设备进行FreqChip芯片的远程烧录。

## 常用开发命令

### 本地开发环境
```bash
# 启动主应用 (支持多架构模式)
npm start                    # 默认架构模式
npm run dev                  # 开发模式 (默认legacy)
npm run dev:legacy          # 传统架构模式
npm run dev:vue3            # Vue3微前端架构模式
npm run dev:mysql            # 启用数据库的开发模式

# Vue3前端开发 (独立开发服务器)
cd .freq_uart_download
npm run serve               # HTTP开发服务器 (默认3000端口)
npm run serve:https         # HTTPS开发服务器
npm run build               # 构建生产版本
npm run lint                # 代码检查

# 数据库操作
npm run db:start            # 启动MySQL Docker容器
npm run db:status          # 查看数据库状态
npm run db:connect         # 连接到数据库
npm run db:logs            # 查看数据库日志

# 清理和重装
npm run clean               # 清理主项目node_modules
npm run clean:vue3         # 清理Vue3项目node_modules
npm run setup:dev           # 开发环境设置
npm run setup:prod          # 生产环境设置
```

### WSL2远程开发
```bash
# 连接到WSL2环境 (免密登录)
ssh -p 1022 arch-wsl

# 在WSL2中启动Vue3开发服务器
cd /home/gump/freqchip-web-burn/web_burn/main-app
npm run serve -- --host 0.0.0.0 --port 3000

# WSL2中FRP客户端管理
ps aux | grep frp                    # 检查FRP进程
```

### 部署和测试
```bash
# 健康检查
curl http://localhost:3000/api/status    # API状态检查
curl http://localhost:3000/health       # 健康检查

# FRP隧道测试
curl -I http://www.gumpyang.com.cn:6001      # 测试frp映射
curl -I https://www.gumpyang.com.cn/webserialburn/  # 测试完整链路

# 自动化部署
./deploy.sh                      # 执行部署脚本
./scripts/health-check.sh --quick  # 快速健康检查
```

## 高层架构

### 混合架构模式
项目支持两种架构模式，通过环境变量`ARCHITECTURE_MODE`控制：

1. **Legacy模式** (`ARCHITECTURE_MODE=legacy`)
   - 传统Node.js服务器架构
   - 多页面HTML静态文件服务
   - 支持独立的develop/programmer页面路由

2. **Vue3模式** (`ARCHITECTURE_MODE=vue3`)
   - Vue3微前端SPA架构
   - 单页面应用，所有路由返回index.html
   - 支持多子应用扩展（目前包含串口烧录工具）

### 核心组件架构

**应用入口** (`app.js`):
- `ArchitectureManager` - 统一架构管理器，负责配置加载和模式切换
- `DatabaseManager` - 数据库管理器（可选，用于存储烧录记录）
- `FreqChipWebBurnApp` - 主应用类，负责初始化和启动

**配置管理** (`config/architecture.js`):
- 环境变量驱动的配置系统
- 支持开发/生产环境自动适配
- 集成Web Serial API、安全、数据库等模块配置

**前端应用结构**:
- `.freq_uart_download/` - Vue3串口烧录工具（独立Vue项目）
- `main-app/` - Vue3微前端应用容器（待迁移）
- `public/` - 传统静态资源（Legacy模式使用）

### 网络架构流程

```
用户浏览器 → 阿里云ECS (Nginx + SSL + FRP Server) → 本地环境 (FRP Client + Web应用) → USB → FreqChip芯片
```

**关键访问路径**:
- ECS首页: `https://www.gumpyang.com.cn`
- 烧录工具: `https://www.gumpyang.com.cn/webserialburn` (通过Nginx反向代理到本地3000端口)
- 本地开发: `http://localhost:3000`

### WSL2部署架构

项目专门针对WSL2环境进行了优化，包含：
- Windows端口转发脚本（解决WSL2 NAT问题）
- FRP客户端管理脚本
- 防火墙自动配置
- 免密SSH登录配置

**WSL2开发流程**:
1. Windows本地开发 → 2. 部署到WSL2 → 3. FRP隧道映射 → 4. ECS公网访问

### 数据库设计（可选）

启用数据库时，支持：
- MySQL数据库连接池
- Sequelize ORM
- 烧录记录存储
- 健康检查集成

## 部署架构

### 开发环境
- 本地开发环境: Windows 11
- WSL2开发环境: Arch Linux  
- FRP客户端: 连接ECS服务器(端口17080)

### 生产部署环境
- Linux服务器 (推荐Arch Linux)
- FRP客户端自动服务
- USB串口权限配置

### SSL证书和反向代理
- 使用阿里云ECS服务器作为前端
- 通过Nginx反向代理 /webserialburn/ 路径到本地3000端口
- ECS上配置Let's Encrypt SSL证书

## 开发规范

### Git提交规范
- 使用中文进行git提交
- 遵循commitizen风格
- 不要提交生成的.o、.bin等二进制文件

### 代码规范
- C语言代码中，log和printf输出必须使用英文，不要使用中文
- Vue3组件支持i18n国际化
- Web Serial API仅支持HTTPS环境

### WSL2特定注意事项
- 使用 ssh -p 1022 arch-wsl 进行登录，不需要登录密码
- FRP服务器连接端口是17080
- 需要配置Windows端口转发以解决WSL2 NAT问题

## CodeBuddy Added Memories
- 现在有一个硬性要求 localPort 必须是 3000 ，所以这部分不要变动