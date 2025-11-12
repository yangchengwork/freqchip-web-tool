# FreqChip Web烧录工具部署架构

## 项目概述

FreqChip Web烧录工具是一个基于Web的芯片烧录解决方案,支持通过浏览器远程烧录FreqChip系列芯片。

## 系统架构图

```
┌─────────────────────────────────────────────────────────────┐
│                         Internet                            │
└────────────────────────┬────────────────────────────────────┘
                         │ HTTPS (443)
                         ▼
┌─────────────────────────────────────────────────────────────┐
│               阿里云 ECS 服务器 (公网)                        │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Let's Encrypt SSL证书                                │  │
│  │  - fullchain.pem                                     │  │
│  │  - privkey.pem                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                         │                                   │
│  ┌──────────────────────▼──────────────────────────────┐  │
│  │  Nginx (反向代理)                                      │  │
│  │  - HTTPS → HTTP                                      │  │
│  │  - 负载均衡                                            │  │
│  │  - 请求转发到 127.0.0.1:6000                          │  │
│  └──────────────────────┬──────────────────────────────┘  │
│                         │                                   │
│  ┌──────────────────────▼──────────────────────────────┐  │
│  │  FRP Server (frps)                                   │  │
│  │  - 监听端口: 7000 (客户端连接)                         │  │
│  │  - 映射端口: 6000 (Web流量)                           │  │
│  │  - Dashboard: 7500                                   │  │
│  └──────────────────────┬──────────────────────────────┘  │
└─────────────────────────┼───────────────────────────────────┘
                          │ FRP隧道 (加密)
                          │
        ┌─────────────────┴─────────────────┐
        │                                   │
        ▼                                   ▼
┌───────────────────┐              ┌───────────────────┐
│  Windows 11       │              │  Linux生产服务器   │
│  (本地开发环境)    │              │                   │
│  ┌─────────────┐  │              │  ┌─────────────┐  │
│  │ FRP Client  │  │              │  │ FRP Client  │  │
│  │   (frpc)    │  │              │  │   (frpc)    │  │
│  └──────┬──────┘  │              │  └──────┬──────┘  │
│         │         │              │         │         │
│  ┌──────▼──────┐  │              │  ┌──────▼──────┐  │
│  │ Web应用     │  │              │  │ Web应用     │  │
│  │ (Node.js)   │  │              │  │ (Node.js)   │  │
│  │ localhost:  │  │              │  │ localhost:  │  │
│  │   3000      │  │              │  │   3000      │  │
│  └──────┬──────┘  │              │  └──────┬──────┘  │
│         │         │              │         │         │
│  ┌──────▼──────┐  │              │  ┌──────▼──────┐  │
│  │ USB串口驱动 │  │              │  │ USB串口驱动 │  │
│  └──────┬──────┘  │              │  └──────┬──────┘  │
│         │         │              │         │         │
│  ┌──────▼──────┐  │              │  ┌──────▼──────┐  │
│  │FreqChip芯片 │  │              │  │FreqChip芯片 │  │
│  └─────────────┘  │              │  └─────────────┘  │
└───────────────────┘              └───────────────────┘
```

## 数据流向

### 用户访问流程

```
用户浏览器
  │
  ├─1─→ HTTPS请求: https://yourdomain.com/webserialburn/
  │
  ▼
ECS Nginx
  │
  ├─2─→ SSL终止,解密HTTPS
  │
  ├─3─→ 路径匹配 /webserialburn/ → 反向代理到 http://127.0.0.1:6000/
  │     (去除 /webserialburn/ 前缀)
  │
  ▼
ECS FRP Server (frps)
  │
  ├─4─→ 通过FRP隧道转发到客户端
  │
  ▼
本地 FRP Client (frpc)
  │
  ├─5─→ 转发到 http://127.0.0.1:3000
  │
  ▼
本地 Web应用
  │
  ├─6─→ 处理请求,返回网页或执行烧录操作
  │
  ▼
本地 USB串口
  │
  └─7─→ 烧录FreqChip芯片
```

## 部署环境

### 阿里云ECS配置

**推荐配置**:
- CPU: 1核
- 内存: 2GB
- 系统盘: 40GB
- 带宽: 1-5Mbps
- 操作系统: Ubuntu 22.04 LTS 或 CentOS 8

**安全组规则**:

| 方向 | 协议 | 端口 | 授权对象 | 说明 |
|------|------|------|----------|------|
| 入 | TCP | 22 | 管理IP | SSH管理 |
| 入 | TCP | 80 | 0.0.0.0/0 | HTTP(证书验证) |
| 入 | TCP | 443 | 0.0.0.0/0 | HTTPS访问 |
| 入 | TCP | 7000 | 0.0.0.0/0 | FRP客户端连接 |
| 入 | TCP | 7500 | 管理IP | FRP Dashboard |

### 本地开发环境(Windows 11)

**软件要求**:
- Node.js >= 18.x
- Python >= 3.8 (如需要)
- USB串口驱动
- FRP Client (frpc)
- NSSM (Windows服务管理)

**硬件要求**:
- USB接口用于连接芯片
- 稳定网络连接

### 生产环境(Linux服务器)

**软件要求**:
- Node.js >= 18.x
- USB串口驱动
- FRP Client (frpc)
- systemd

**硬件要求**:
- USB接口
- 稳定网络连接

## 完整部署流程

### 第一步: 域名和DNS配置

1. 购买域名并完成备案(阿里云需要)
2. 在域名DNS管理中添加A记录:
   ```
   类型: A
   主机记录: @
   记录值: <ECS公网IP>
   TTL: 600
   ```
3. 验证DNS解析:
   ```bash
   ping yourdomain.com
   ```

### 第二步: ECS基础环境配置

1. 连接到ECS:
   ```bash
   ssh root@<ecs_ip>
   ```

2. 更新系统:
   ```bash
   # Ubuntu
   sudo apt update && sudo apt upgrade -y
   
   # CentOS
   sudo yum update -y
   ```

3. 安装基础工具:
   ```bash
   # Ubuntu
   sudo apt install -y wget curl vim net-tools
   
   # CentOS
   sudo yum install -y wget curl vim net-tools
   ```

### 第三步: SSL证书申请

参考文档: [01-ssl-certificate.md](./01-ssl-certificate.md)

```bash
# 安装certbot
sudo apt install -y certbot python3-certbot-nginx

# 申请证书
sudo certbot certonly --standalone \
  -d yourdomain.com \
  -d www.yourdomain.com \
  --email your-email@example.com \
  --agree-tos
```

### 第四步: 安装和配置Nginx

参考文档: [02-nginx-config.md](./02-nginx-config.md)

1. 安装Nginx:
   ```bash
   sudo apt install -y nginx
   ```

2. 配置HTTPS反向代理:
   ```bash
   sudo nano /etc/nginx/sites-available/web-burn
   ```

3. 启用配置:
   ```bash
   sudo ln -s /etc/nginx/sites-available/web-burn /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

### 第五步: 安装和配置FRP Server

参考文档: [03-frp-setup.md](./03-frp-setup.md)

1. 下载FRP:
   ```bash
   cd /opt
   sudo wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz
   sudo tar -xzf frp_0.52.3_linux_amd64.tar.gz
   sudo mv frp_0.52.3_linux_amd64 frp
   ```

2. 配置frps:
   ```bash
   sudo nano /opt/frp/frps.toml
   ```

3. 创建systemd服务并启动:
   ```bash
   sudo systemctl enable frps
   sudo systemctl start frps
   ```

### 第六步: 本地FRP Client配置

**Windows环境**:

1. 下载Windows版FRP
2. 配置`frpc.toml`
3. 使用NSSM安装为Windows服务
4. 启动服务

**Linux环境**:

1. 下载Linux版FRP
2. 配置`frpc.toml`
3. 创建systemd服务
4. 启动服务

### 第七步: Web应用部署

1. 克隆或上传项目代码
2. 安装依赖:
   ```bash
   npm install
   ```
3. 配置环境变量
4. 启动应用:
   ```bash
   # 开发模式
   npm run dev
   
   # 生产模式
   npm run build
   npm run start
   ```

### 第八步: 验证部署

1. 检查各服务状态:
   ```bash
   # ECS上
   sudo systemctl status nginx
   sudo systemctl status frps
   
   # 本地
   systemctl status frpc  # Linux
   sc query frpc          # Windows
   ```

2. 测试访问:
   ```bash
   # 从ECS测试本地端口
   curl http://127.0.0.1:6000
   ```

3. 浏览器访问:
   ```
   https://yourdomain.com/webserialburn/
   ```
   
   注意:根路径 `https://yourdomain.com/` 由ECS本地处理,仅 `/webserialburn/` 路径转发到本地烧录工具

4. 检查SSL证书:
   - 浏览器地址栏应显示锁图标
   - 查看证书信息确认为Let's Encrypt签发

## 安全配置

### 1. SSH安全加固

```bash
# 修改SSH配置
sudo nano /etc/ssh/sshd_config

# 建议配置:
Port 22222                    # 更改默认端口
PermitRootLogin no            # 禁止root直接登录
PasswordAuthentication no     # 禁用密码登录,仅使用密钥
AllowUsers your_user          # 限制允许登录的用户

# 重启SSH
sudo systemctl restart sshd
```

### 2. 防火墙配置

```bash
# Ubuntu (ufw)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 7000/tcp
sudo ufw enable

# CentOS (firewalld)
sudo firewall-cmd --set-default-zone=public
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --permanent --add-port=7000/tcp
sudo firewall-cmd --reload
```

### 3. fail2ban防暴力破解

```bash
# 安装
sudo apt install -y fail2ban

# 配置
sudo nano /etc/fail2ban/jail.local

# 内容:
[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 3
bantime = 3600

# 启动
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

### 4. 定期更新

```bash
# 创建自动更新脚本
sudo nano /etc/cron.weekly/system-update

#!/bin/bash
apt update && apt upgrade -y
certbot renew --quiet
systemctl reload nginx

# 赋予执行权限
sudo chmod +x /etc/cron.weekly/system-update
```

## 监控和维护

### 1. 日志查看

```bash
# Nginx日志
sudo tail -f /var/log/nginx/web-burn-access.log
sudo tail -f /var/log/nginx/web-burn-error.log

# FRP日志
sudo tail -f /var/log/frp/frps.log

# 系统日志
sudo journalctl -u nginx -f
sudo journalctl -u frps -f
```

### 2. 性能监控

```bash
# 安装htop
sudo apt install -y htop

# 查看系统资源
htop

# 查看网络连接
netstat -tunlp

# 查看磁盘使用
df -h
```

### 3. 证书续期

```bash
# 测试续期
sudo certbot renew --dry-run

# 手动续期
sudo certbot renew
sudo systemctl reload nginx
```

### 4. 备份策略

```bash
# 备份脚本
#!/bin/bash
BACKUP_DIR="/backup/$(date +%Y%m%d)"
mkdir -p $BACKUP_DIR

# 备份Nginx配置
cp -r /etc/nginx/sites-available $BACKUP_DIR/
cp -r /etc/nginx/sites-enabled $BACKUP_DIR/

# 备份FRP配置
cp /opt/frp/frps.toml $BACKUP_DIR/

# 备份SSL证书
cp -r /etc/letsencrypt $BACKUP_DIR/

# 压缩
tar -czf $BACKUP_DIR.tar.gz $BACKUP_DIR
rm -rf $BACKUP_DIR
```

## 故障排查

### 问题1: 无法通过HTTPS访问

**检查步骤**:
1. 确认DNS解析正确
2. 检查ECS安全组80/443端口开放
3. 检查Nginx状态: `sudo systemctl status nginx`
4. 检查SSL证书: `sudo certbot certificates`
5. 查看Nginx错误日志

### 问题2: 502 Bad Gateway

**可能原因**:
- frps服务未运行
- frpc客户端未连接
- 本地Web应用未启动

**检查步骤**:
1. ECS: `sudo systemctl status frps`
2. 查看frps日志,确认客户端已连接
3. 本地测试: `curl http://127.0.0.1:3000`

### 问题3: frpc连接失败

**检查步骤**:
1. 确认ECS 7000端口开放
2. 检查frps服务状态
3. 验证token是否一致
4. 测试端口连通性: `telnet <ecs_ip> 7000`

### 问题4: 烧录失败

**检查步骤**:
1. 确认USB设备已连接
2. 检查串口驱动是否安装
3. 验证串口权限(Linux需要)
4. 查看Web应用日志

## 扩展和优化

### 1. 高可用部署

- 多台ECS负载均衡
- 使用阿里云SLB
- Redis会话共享
- 数据库主从复制

### 2. CDN加速

- 接入阿里云CDN
- 静态资源分离
- 图片/固件文件CDN缓存

### 3. 容器化部署

- Docker化Web应用
- Docker Compose编排
- Kubernetes集群部署

### 4. CI/CD自动化

- GitHub Actions自动构建
- 自动化测试
- 自动部署到生产环境

## 成本估算

### 阿里云ECS

- 1核2GB配置: ¥50-100/月
- 1Mbps带宽: ¥23/月
- 域名: ¥50-100/年
- SSL证书: 免费(Let's Encrypt)

**总计**: 约 ¥100-150/月

## 技术支持

### 相关文档

- [SSL证书申请](./01-ssl-certificate.md)
- [Nginx配置](./02-nginx-config.md)
- [FRP内网穿透](./03-frp-setup.md)

### 外部资源

- Nginx官方文档: https://nginx.org/en/docs/
- Let's Encrypt: https://letsencrypt.org/zh-cn/
- FRP项目: https://github.com/fatedier/frp
- Node.js文档: https://nodejs.org/docs/

## 更新日志

- 2025-01-10: 初始版本创建
