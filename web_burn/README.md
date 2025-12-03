# FreqChip Web烧录工具 - 部署文档

## 项目简介

FreqChip Web烧录工具是一个基于Web的芯片烧录解决方案,支持通过HTTPS安全访问,实现远程烧录FreqChip系列芯片。

## 架构概述

```
Internet → 阿里云ECS (Nginx + SSL + FRP Server) → 本地环境 (FRP Client + Web应用) → FreqChip芯片
```

- **访问地址**: 
  - ECS首页: `https://www.gumpyang.com.cn`
  - 烧录工具: `https://www.gumpyang.com.cn/webserialburn`
- **阿里云ECS**: 提供公网入口、SSL证书、反向代理
- **内网穿透(FRP)**: 将 `/webserialburn/` 路径的请求转发到本地环境
- **本地环境**: Windows开发或Linux生产,运行Web应用并通过USB连接芯片

## 快速开始

### 前置要求

1. 阿里云ECS服务器(1核2GB即可)
2. 已备案的域名
3. 本地开发环境: Windows 11或Linux(推荐Arch Linux)
4. USB接口连接FreqChip芯片

### 部署步骤

按照以下顺序完成部署:

1. **[SSL证书申请](./docs/01-ssl-certificate.md)**
   - 配置域名DNS解析
   - 安装certbot
   - 申请Let's Encrypt免费证书
   - 配置自动续期

2. **[Nginx配置](./docs/02-nginx-config.md)**
   - 安装Nginx
   - 配置HTTPS和反向代理
   - 优化性能和安全
   - 日志管理

3. **[FRP内网穿透](./docs/03-frp-setup.md)**
   - ECS安装frps服务端
   - 本地安装frpc客户端
   - 配置隧道映射
   - 设置开机自启
   - [WSL2环境FRP配置](./frp/README.md) - 专门针对WSL2环境的FRP客户端配置指南

4. **[完整部署架构](./docs/04-deployment-architecture.md)**
   - 系统架构详解
   - 完整部署流程
   - 安全配置
   - 监控和维护

5. **[Arch Linux开发环境](./docs/05-archlinux-dev-setup.md)**
   - Arch Linux开发环境配置
   - 串口权限设置
   - FRP客户端安装
   - 开发工作流程

## 文档导航

### 基础配置

| 文档 | 说明 |
|------|------|
| [01-ssl-certificate.md](./docs/01-ssl-certificate.md) | Let's Encrypt SSL证书申请和续期 |
| [02-nginx-config.md](./docs/02-nginx-config.md) | Nginx HTTPS反向代理配置 |
| [03-frp-setup.md](./docs/03-frp-setup.md) | FRP内网穿透配置(服务端和客户端) |

### 开发环境

| 文档 | 说明 |
|------|------|
| [05-archlinux-dev-setup.md](./docs/05-archlinux-dev-setup.md) | Arch Linux开发环境配置指南 |

### 架构和运维

| 文档 | 说明 |
|------|------|
| [04-deployment-architecture.md](./docs/04-deployment-architecture.md) | 完整部署架构、流程和故障排查 |
| [06-architecture-guide.md](./docs/06-architecture-guide.md) | 系统架构设计指南 |

### 部署规范

| 文档 | 说明 |
|------|------|
| [07-quick-deployment.md](./docs/07-quick-deployment.md) | 15分钟快速部署指南 |
| [08-deployment-spec.md](./docs/08-deployment-spec.md) | 详细技术规范和运维指南 |

### 自动化脚本

| 脚本 | 说明 |
|------|------|
| [scripts/deploy.sh](./scripts/deploy.sh) | 自动化部署脚本 |
| [scripts/health-check.sh](./scripts/health-check.sh) | 健康检查脚本 |

## 目录结构

```
web_burn/
├── docs/                              # 文档目录
│   ├── 01-ssl-certificate.md          # SSL证书申请指南
│   ├── 02-nginx-config.md             # Nginx配置指南
│   ├── 03-frp-setup.md                # FRP内网穿透配置
│   ├── 04-deployment-architecture.md  # 部署架构说明
│   ├── 05-archlinux-dev-setup.md      # Arch Linux开发环境配置
│   ├── 06-architecture-guide.md       # 系统架构设计指南
│   ├── 07-quick-deployment.md         # 快速部署指南
│   └── 08-deployment-spec.md          # 详细技术规范
├── frp/                               # FRP客户端配置(W SL2环境)
│   ├── frpc.toml                      # FRP客户端配置文件
│   ├── README.md                      # WSL2环境FRP配置说明
│   └── scripts/                       # FRP相关脚本
│       ├── install-frpc-wsl.sh        # FRP客户端安装脚本(WSL2)
│       ├── frpc-wsl.sh                # FRP客户端管理脚本(WSL2)
│       ├── setup-port-forward.bat     # Windows端口转发配置脚本
│       ├── cleanup-port-forward.bat   # Windows端口转发清理脚本
│       └── windows-firewall-config.bat # Windows防火墙配置脚本
├── scripts/                           # 自动化脚本
│   ├── deploy.sh                      # 自动化部署脚本
│   └── health-check.sh                # 健康检查脚本
├── main-app/                          # Vue3微前端应用
├── public/                            # 传统架构静态资源
├── app.js                             # 统一应用入口
├── server.js                          # 传统Node.js服务器
├── AGENTS.md                          # 协作开发规范
└── README.md                          # 本文件
```

## 技术栈

### 服务端(阿里云ECS)
- **操作系统**: Ubuntu 22.04 LTS / CentOS 8
- **Web服务器**: Nginx
- **SSL证书**: Let's Encrypt (certbot)
- **内网穿透**: FRP Server (frps)

### 客户端(本地环境)
- **开发环境**: Windows 11 (支持WSL2) / Arch Linux
- **生产环境**: Linux (Ubuntu/CentOS/Arch)
- **内网穿透**: FRP Client (frpc)
- **Web应用**: Node.js + Vue3微前端架构
- **WSL2支持**: 提供专门的FRP配置脚本和端口转发解决方案

### 通信协议
- **外部访问**: HTTPS (443)
- **应用服务**: HTTP (3000)
- **内网穿透**: FRP隧道 (7000)
- **芯片通信**: USB串口 / Web Serial API

## 快速部署

### 一键部署
```bash
# 下载并执行部署脚本
sudo curl -fsSL https://your-domain.com/scripts/deploy.sh | bash

# 或使用Git克隆后执行
git clone <repository-url>
cd web_burn
sudo ./scripts/deploy.sh --env production
```

### 健康检查
```bash
# 快速健康检查
./scripts/health-check.sh --quick

# 完整健康检查
./scripts/health-check.sh --full

# 持续监控
./scripts/health-check.sh --continuous --interval 300
```

## 开发规范

### Git提交规范
- 使用中文进行提交
- 遵循commitizen风格
- 不提交.o、.bin等二进制文件

### 代码规范
- C语言代码中,log和printf必须使用英文输出

## 安全说明

### SSL/TLS加密
- 使用Let's Encrypt免费SSL证书
- 强制HTTPS访问,HTTP自动重定向
- TLS 1.2+加密协议

### 访问控制
- 支持IP白名单
- 支持HTTP Basic认证
- FRP隧道token认证

### 防护措施
- Nginx速率限制
- fail2ban防暴力破解
- 定期安全更新

## 常见问题

### Q: 为什么要用内网穿透?
A: 本地开发环境通常在内网,无法直接被公网访问。通过FRP将阿里云ECS的流量转发到本地,实现远程访问。

### Q: ECS配置要求高吗?
A: 不高。1核2GB配置即可,主要作为流量中转,实际计算在本地完成。

### Q: SSL证书需要付费吗?
A: 不需要。使用Let's Encrypt免费证书,90天有效期,支持自动续期。

### Q: 支持多个客户端同时连接吗?
A: 支持。FRP Server可以同时接受多个客户端连接,每个客户端使用不同的remote_port。

### Q: 如何从开发环境切换到生产环境?
A: 只需在生产Linux服务器上部署frpc和Web应用,关闭开发环境的frpc即可。配置完全相同。

## 成本估算

- 阿里云ECS: ¥50-100/月
- 带宽费用: ¥23/月起
- 域名: ¥50-100/年
- SSL证书: 免费

**月度总成本**: 约 ¥100-150

## 下一步计划

- [ ] 开发Web前端界面
- [ ] 实现芯片烧录逻辑
- [ ] 添加烧录进度实时反馈
- [ ] 支持多种FreqChip芯片型号
- [ ] 添加用户认证和权限管理
- [ ] 实现烧录历史记录

## 参考资源

- [Nginx官方文档](https://nginx.org/en/docs/)
- [Let's Encrypt文档](https://letsencrypt.org/zh-cn/)
- [FRP项目地址](https://github.com/fatedier/frp)
- [阿里云ECS文档](https://help.aliyun.com/product/25365.html)

## 许可证

待定

## 贡献

待定

---

**最后更新**: 2025-01-10
