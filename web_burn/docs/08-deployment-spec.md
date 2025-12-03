# FreqChip Web烧录工具 - 详细技术规范

## 📋 文档信息

- **版本**: v1.0.0
- **更新日期**: 2025-11-18
- **适用范围**: 运维团队、系统管理员
- **维护周期**: 季度更新或重大版本变更时

## 🎯 概述

本文档提供FreqChip Web烧录工具的完整技术规范，包括系统架构、部署流程、运维管理和安全规范，确保生产环境的稳定、安全和高效运行。

---

## 🏗️ 技术架构和系统要求

### 系统架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        用户访问层                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │   Web浏览器  │  │   移动设备   │  │   API客户端  │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │ HTTPS
┌─────────────────────────────────────────────────────────────┐
│                    边缘服务层 (ECS)                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │    Nginx    │  │   FRP服务端  │  │   SSL证书   │         │
│  │  反向代理    │  │   内网穿透   │  │   Let's Encrypt │      │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │ FRP隧道
┌─────────────────────────────────────────────────────────────┐
│                    本地服务层                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │ FRP客户端   │  │   Node.js   │  │   Web Serial API│    │
│  │             │  │    应用服务  │  │   芯片通信   │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │ USB/Serial
┌─────────────────────────────────────────────────────────────┐
│                     硬件设备层                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │
│  │ FreqChip芯片 │  │   烧录器设备 │  │   开发板    │         │
│  └─────────────┘  └─────────────┘  └─────────────┘         │
└─────────────────────────────────────────────────────────────┘
```

### 硬件规格要求

#### 最小配置
- **CPU**: 2核心 2.0GHz
- **内存**: 4GB RAM
- **存储**: 20GB可用空间
- **网络**: 100Mbps带宽

#### 推荐配置
- **CPU**: 4核心 2.5GHz
- **内存**: 8GB RAM
- **存储**: 50GB SSD
- **网络**: 1Gbps带宽

#### 生产环境配置
- **CPU**: 8核心 3.0GHz
- **内存**: 16GB RAM
- **存储**: 100GB NVMe SSD
- **网络**: 10Gbps带宽
- **冗余**: 双网卡、双电源

### 软件依赖要求

#### 操作系统支持

| 操作系统 | 版本要求 | 支持状态 | 备注 |
|---------|---------|---------|------|
| Ubuntu | 20.04+ | ✅ 完全支持 | 推荐LTS版本 |
| CentOS | 8+ | ✅ 完全支持 | 需启用EPEL |
| Debian | 11+ | ✅ 完全支持 | Stable版本 |
| Arch Linux | 滚动更新 | ✅ 完全支持 | 需定期更新 |
| Windows | 10/11 | ✅ 基础支持 | 开发环境 |
| macOS | 12+ | ✅ 基础支持 | 开发环境 |

#### 运行时环境

**Node.js环境**:
- **版本**: 18.x - 20.x LTS
- **包管理器**: npm 9.x+ 或 yarn 1.22+
- **进程管理**: PM2 5.x+

**系统依赖**:
```bash
# Ubuntu/Debian
sudo apt-get update
sudo apt-get install -y curl wget git nginx

# CentOS/RHEL
sudo yum install -y curl wget git nginx

# Arch Linux
sudo pacman -Syu curl wget git nginx
```

#### Web服务组件

**Nginx配置**:
- **版本**: 1.20+
- **模块**: ngx_http_proxy_module, ngx_http_ssl_module
- **配置**: 反向代理、SSL终端、负载均衡

**FRP内网穿透**:
- **版本**: 0.52.0+
- **协议**: TCP/HTTP/HTTPS
- **加密**: TLS 1.3

### 网络架构要求

#### 端口配置

| 端口 | 协议 | 用途 | 来源 | 目标 |
|------|------|------|------|------|
| 80 | HTTP | Web访问 | 用户 | Nginx |
| 443 | HTTPS | 安全Web访问 | 用户 | Nginx |
| 3000 | HTTP | 应用服务 | Nginx | Node.js |
| 8080 | HTTP | Vue3开发服务 | Nginx | Vue3 |
| 22 | SSH | 管理访问 | 运维 | 服务器 |
| 7000 | TCP | FRP服务端 | FRP客户端 | FRP服务端 |

#### 带宽要求

**并发连接数**:
- **最小**: 50并发连接
- **推荐**: 200并发连接
- **生产**: 1000+并发连接

**带宽需求**:
- **基础**: 10Mbps (1-2用户)
- **标准**: 100Mbps (10-20用户)
- **企业**: 1Gbps (100+用户)

#### 安全域划分

```yaml
安全域:
  外网域:
    - 用户访问
    - API网关
    - 负载均衡

  DMZ域:
    - Nginx反向代理
    - SSL终端
    - WAF防护

  应用域:
    - Node.js应用
    - FRP服务端
    - 缓存服务

  数据域:
    - 日志存储
    - 配置管理
    - 备份存储
```

---

## 🚀 完整部署流程和检查清单

### 阶段1: 环境准备 (30分钟)

#### [ ] 服务器基础配置

**系统更新**:
```bash
# Ubuntu/Debian
sudo apt-get update && sudo apt-get upgrade -y

# CentOS/RHEL
sudo yum update -y

# Arch Linux
sudo pacman -Syu
```

**时区配置**:
```bash
sudo timedatectl set-timezone Asia/Shanghai
sudo timedatectl set-ntp true
```

**主机名配置**:
```bash
sudo hostnamectl set-hostname freqchip-web-burn
echo "127.0.0.1 freqchip-web-burn" | sudo tee -a /etc/hosts
```

#### [ ] 用户和权限配置

**创建应用用户**:
```bash
sudo useradd -m -s /bin/bash freqchip
sudo usermod -aG sudo freqchip
```

**配置SSH密钥**:
```bash
sudo mkdir -p /home/freqchip/.ssh
sudo cp ~/.ssh/authorized_keys /home/freqchip/.ssh/
sudo chown -R freqchip:freqchip /home/freqchip/.ssh
sudo chmod 700 /home/freqchip/.ssh
sudo chmod 600 /home/freqchip/.ssh/authorized_keys
```

#### [ ] 防火墙配置

**UFW配置 (Ubuntu)**:
```bash
sudo ufw enable
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow from 10.0.0.0/8 to any port 22
```

**firewalld配置 (CentOS)**:
```bash
sudo systemctl enable firewalld
sudo systemctl start firewalld
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --reload
```

#### [ ] 系统优化配置

**文件描述符限制**:
```bash
echo "* soft nofile 65536" | sudo tee -a /etc/security/limits.conf
echo "* hard nofile 65536" | sudo tee -a /etc/security/limits.conf
echo "fs.file-max = 2097152" | sudo tee -a /etc/sysctl.conf
```

**内核参数优化**:
```bash
cat << EOF | sudo tee /etc/sysctl.d/99-freqchip.conf
net.core.somaxconn = 65535
net.ipv4.tcp_max_syn_backlog = 65535
net.core.netdev_max_backlog = 5000
vm.swappiness = 10
EOF

sudo sysctl -p /etc/sysctl.d/99-freqchip.conf
```

### 阶段2: 应用部署 (45分钟)

#### [ ] Node.js环境安装

**使用NodeSource仓库**:
```bash
# 安装Node.js 20.x LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 验证安装
node --version
npm --version
```

**配置npm镜像**:
```bash
npm config set registry https://registry.npmmirror.com
npm config set disturl https://npmmirror.com/dist
```

#### [ ] 项目代码部署

**代码获取**:
```bash
# 切换到应用用户
sudo su - freqchip

# 克隆项目
git clone <repository-url> /opt/freqchip-web-burn
cd /opt/freqchip-web-burn

# 设置权限
sudo chown -R freqchip:freqchip /opt/freqchip-web-burn
chmod -R 755 /opt/freqchip-web-burn
```

**依赖安装**:
```bash
# 安装主项目依赖
npm ci --production

# 安装Vue3应用依赖
cd main-app
npm ci --production
cd ..

# 全局安装PM2
sudo npm install -g pm2
```

#### [ ] 环境配置

**生产环境配置**:
```bash
# 复制配置模板
cp .env.example .env.production

# 编辑配置文件
nano .env.production
```

**配置内容**:
```env
# 应用配置
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
ARCHITECTURE_MODE=vue3

# 安全配置
CORS_ORIGIN=https://www.gumpyang.com.cn
RATE_LIMIT_WINDOW=15
RATE_LIMIT_MAX=100

# 功能配置
WEBSERIAL_ENABLED=true
LOG_FILE_ENABLED=true
LOG_LEVEL=info

# 监控配置
MONITORING_ENABLED=true
HEALTH_CHECK_INTERVAL=30
```

#### [ ] 服务配置

**PM2配置文件**:
```bash
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'freqchip-web-burn',
    script: 'app.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024'
  }]
};
EOF
```

**创建日志目录**:
```bash
mkdir -p logs
chmod 755 logs
```

**启动服务**:
```bash
# 启动应用
pm2 start ecosystem.config.js

# 保存PM2配置
pm2 save

# 设置开机自启
pm2 startup
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u freqchip --hp /home/freqchip
```

### 阶段3: 网络配置 (60分钟)

#### [ ] SSL证书配置

**安装Certbot**:
```bash
# Ubuntu/Debian
sudo apt-get install -y certbot python3-certbot-nginx

# CentOS/RHEL
sudo yum install -y certbot python3-certbot-nginx
```

**申请SSL证书**:
```bash
# 申请证书
sudo certbot --nginx -d www.gumpyang.com.cn -d gumpyang.com.cn

# 设置自动续期
sudo crontab -e
# 添加: 0 12 * * * /usr/bin/certbot renew --quiet
```

#### [ ] Nginx配置

**创建站点配置**:
```bash
sudo nano /etc/nginx/sites-available/freqchip-web-burn
```

**配置内容**:
```nginx
# 上游服务器配置
upstream freqchip_backend {
    server 127.0.0.1:3000;
    keepalive 32;
}

# HTTP重定向到HTTPS
server {
    listen 80;
    server_name www.gumpyang.com.cn gumpyang.com.cn;
    return 301 https://$server_name$request_uri;
}

# HTTPS主配置
server {
    listen 443 ssl http2;
    server_name www.gumpyang.com.cn;

    # SSL配置
    ssl_certificate /etc/letsencrypt/live/www.gumpyang.com.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/www.gumpyang.com.cn/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # 安全头部
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # 代理配置
    location / {
        proxy_pass http://freqchip_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # Web Serial API支持
    location /webserialburn {
        proxy_pass http://freqchip_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
        proxy_pass http://freqchip_backend;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # 健康检查
    location /health {
        proxy_pass http://freqchip_backend;
        access_log off;
    }
}
```

**启用站点**:
```bash
sudo ln -s /etc/nginx/sites-available/freqchip-web-burn /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

#### [ ] FRP配置

**FRP服务端配置** (ECS服务器):
```bash
# 下载FRP
wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz
tar -xzf frp_0.52.3_linux_amd64.tar.gz
sudo cp frp_0.52.3_linux_amd64/frps /usr/local/bin/
sudo mkdir -p /etc/frp

# 创建服务端配置
sudo nano /etc/frp/frps.toml
```

**服务端配置内容**:
```toml
bindPort = 7000
vhostHTTPPort = 80
vhostHTTPSPort = 443

# 认证配置
auth.method = "token"
auth.token = "your_secure_token_here"

# 管理界面
webServer.addr = "0.0.0.0"
webServer.port = 7500
webServer.user = "admin"
webServer.password = "your_admin_password"

# 日志配置
log.level = "info"
log.maxDays = 7
```

**FRP客户端配置** (本地服务器):
```bash
# 本地服务器安装FRP
wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz
tar -xzf frp_0.52.3_linux_amd64.tar.gz
sudo cp frp_0.52.3_linux_amd64/frpc /usr/local/bin/
sudo mkdir -p /etc/frp

# 创建客户端配置
sudo nano /etc/frp/frpc.toml
```

**客户端配置内容**:
```toml
user = "freqchip_client"

serverAddr = "your_ecs_server_ip"
serverPort = 7000

auth.method = "token"
auth.token = "your_secure_token_here"

[[proxies]]
name = "web_burn_http"
type = "http"
localIP = "127.0.0.1"
localPort = 3000
customDomains = ["www.gumpyang.com.cn"]
subdomain = "webserialburn"

[[proxies]]
name = "web_burn_https"
type = "https"
localIP = "127.0.0.1"
localPort = 3000
customDomains = ["www.gumpyang.com.cn"]
subdomain = "webserialburn"
```

### 阶段4: 验证测试 (15分钟)

#### [ ] 服务状态检查

**系统服务检查**:
```bash
# 检查PM2状态
pm2 status
pm2 monit

# 检查Nginx状态
sudo systemctl status nginx

# 检查网络端口
sudo netstat -tlnp | grep -E ':(80|443|3000|7000)'

# 检查磁盘使用
df -h

# 检查内存使用
free -h
```

**应用功能检查**:
```bash
# 健康检查
curl -f http://localhost:3000/health

# API状态检查
curl -f http://localhost:3000/api/status

# 公网访问检查
curl -I https://www.gumpyang.com.cn/webserialburn/

# SSL证书检查
curl -I https://www.gumpyang.com.cn/ | grep -i server
```

#### [ ] 性能基准测试

**并发连接测试**:
```bash
# 安装ab工具
sudo apt-get install -y apache2-utils

# 并发测试
ab -n 1000 -c 50 https://www.gumpyang.com.cn/webserialburn/
```

**响应时间测试**:
```bash
# 安装curl
curl -w "@curl-format.txt" -o /dev/null -s https://www.gumpyang.com.cn/webserialburn/
```

**curl-format.txt**:
```
     time_namelookup:  %{time_namelookup}\n
        time_connect:  %{time_connect}\n
     time_appconnect:  %{time_appconnect}\n
    time_pretransfer:  %{time_pretransfer}\n
       time_redirect:  %{time_redirect}\n
  time_starttransfer:  %{time_starttransfer}\n
                     ----------\n
          time_total:  %{time_total}\n
```

---

## 📊 运维和维护指南

### 监控配置

#### 系统监控

**安装Node Exporter**:
```bash
# 下载并安装Node Exporter
wget https://github.com/prometheus/node_exporter/releases/download/v1.6.1/node_exporter-1.6.1.linux-amd64.tar.gz
tar -xzf node_exporter-1.6.1.linux-amd64.tar.gz
sudo cp node_exporter-1.6.1.linux-amd64/node_exporter /usr/local/bin/
sudo useradd --no-create-home --shell /bin/false node_exporter

# 创建systemd服务
sudo nano /etc/systemd/system/node_exporter.service
```

**Node Exporter服务配置**:
```ini
[Unit]
Description=Node Exporter
After=network.target

[Service]
User=node_exporter
Group=node_exporter
Type=simple
ExecStart=/usr/local/bin/node_exporter

[Install]
WantedBy=multi-user.target
```

**启动监控服务**:
```bash
sudo systemctl enable node_exporter
sudo systemctl start node_exporter
```

#### 应用监控

**PM2监控**:
```bash
# 启动PM2监控
pm2 install pm2-server-monit

# 查看实时监控
pm2 monit

# 生成监控报告
pm2 report
```

**自定义监控脚本**:
```bash
# 创建监控脚本
nano scripts/monitor.sh
```

**监控脚本内容**:
```bash
#!/bin/bash

# 应用监控脚本
LOG_FILE="/opt/freqchip-web-burn/logs/monitor.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

# 检查服务状态
check_service() {
    local service_name=$1
    local service_port=$2

    if ! nc -z localhost $service_port; then
        echo "$DATE ERROR: $service_name on port $service_port is down" >> $LOG_FILE
        # 发送告警通知
        # send_alert "$service_name is down"
    fi
}

# 检查磁盘空间
check_disk_space() {
    local usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
    if [ $usage -gt 80 ]; then
        echo "$DATE WARNING: Disk usage is ${usage}%" >> $LOG_FILE
    fi
}

# 检查内存使用
check_memory() {
    local usage=$(free | awk 'NR==2{printf "%.0f", $3*100/$2}')
    if [ $usage -gt 80 ]; then
        echo "$DATE WARNING: Memory usage is ${usage}%" >> $LOG_FILE
    fi
}

# 执行检查
check_service "freqchip-web-burn" 3000
check_disk_space
check_memory
```

**设置定时任务**:
```bash
# 编辑crontab
crontab -e

# 每5分钟执行一次监控
*/5 * * * * /opt/freqchip-web-burn/scripts/monitor.sh
```

### 日志管理

#### 日志配置

**配置文件日志**:
```bash
# 修改环境配置
nano .env.production
```

**日志配置**:
```env
# 日志配置
LOG_FILE_ENABLED=true
LOG_LEVEL=info
LOG_MAX_SIZE=10m
LOG_MAX_FILES=5
LOG_DATE_PATTERN=YYYY-MM-DD
```

**配置PM2日志轮转**:
```bash
# 安装logrotate
sudo apt-get install -y logrotate

# 创建logrotate配置
sudo nano /etc/logrotate.d/freqchip-web-burn
```

**Logrotate配置**:
```
/opt/freqchip-web-burn/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 freqchip freqchip
    postrotate
        pm2 reloadLogs
    endscript
}
```

#### 日志分析

**日志监控脚本**:
```bash
# 创建日志分析脚本
nano scripts/log-analyzer.sh
```

**日志分析脚本**:
```bash
#!/bin/bash

LOG_DIR="/opt/freqchip-web-burn/logs"
TODAY=$(date +%Y-%m-%d)

# 分析错误日志
analyze_errors() {
    local error_count=$(grep -c "ERROR" $LOG_DIR/combined.log 2>/dev/null || echo 0)
    if [ $error_count -gt 0 ]; then
        echo "发现 $error_count 个错误，详细信息："
        grep "ERROR" $LOG_DIR/combined.log | tail -10
    fi
}

# 分析访问量
analyze_traffic() {
    local access_count=$(grep -c "GET\|POST" $LOG_DIR/access.log 2>/dev/null || echo 0)
    echo "今日访问量: $access_count"
}

# 生成日志报告
generate_report() {
    local report_file="$LOG_DIR/daily-report-$TODAY.log"
    echo "=== $TODAY 日志报告 ===" > $report_file
    analyze_errors >> $report_file
    analyze_traffic >> $report_file

    # 发送报告
    # mail -s "FreqChip Web烧录工具日志报告 $TODAY" admin@example.com < $report_file
}

generate_report
```

### 备份恢复流程

#### 数据备份

**创建备份脚本**:
```bash
# 创建备份脚本
nano scripts/backup.sh
```

**备份脚本内容**:
```bash
#!/bin/bash

BACKUP_DIR="/opt/backups/freqchip-web-burn"
APP_DIR="/opt/freqchip-web-burn"
DATE=$(date +%Y%m%d_%H%M%S)

# 创建备份目录
mkdir -p $BACKUP_DIR

# 备份应用代码
backup_code() {
    tar -czf $BACKUP_DIR/code_$DATE.tar.gz -C $APP_DIR .
    echo "代码备份完成: $BACKUP_DIR/code_$DATE.tar.gz"
}

# 备份配置文件
backup_config() {
    tar -czf $BACKUP_DIR/config_$DATE.tar.gz \
        $APP_DIR/.env.production \
        $APP_DIR/ecosystem.config.js \
        /etc/nginx/sites-available/freqchip-web-burn \
        /etc/frp/
    echo "配置备份完成: $BACKUP_DIR/config_$DATE.tar.gz"
}

# 备份日志
backup_logs() {
    tar -czf $BACKUP_DIR/logs_$DATE.tar.gz -C $APP_DIR logs/
    echo "日志备份完成: $BACKUP_DIR/logs_$DATE.tar.gz"
}

# 清理旧备份
cleanup_old_backups() {
    find $BACKUP_DIR -name "*.tar.gz" -mtime +7 -delete
    echo "旧备份清理完成"
}

# 执行备份
backup_code
backup_config
backup_logs
cleanup_old_backups

echo "备份完成: $DATE"
```

**设置定时备份**:
```bash
# 每天凌晨2点执行备份
0 2 * * * /opt/freqchip-web-burn/scripts/backup.sh >> /var/log/backup.log 2>&1
```

#### 恢复流程

**创建恢复脚本**:
```bash
# 创建恢复脚本
nano scripts/restore.sh
```

**恢复脚本内容**:
```bash
#!/bin/bash

if [ $# -eq 0 ]; then
    echo "用法: $0 <backup_date> (格式: YYYYMMDD_HHMMSS)"
    exit 1
fi

BACKUP_DATE=$1
BACKUP_DIR="/opt/backups/freqchip-web-burn"
APP_DIR="/opt/freqchip-web-burn"

# 停止服务
echo "停止应用服务..."
pm2 stop freqchip-web-burn
sudo systemctl stop nginx

# 恢复应用代码
restore_code() {
    if [ -f "$BACKUP_DIR/code_$BACKUP_DATE.tar.gz" ]; then
        tar -xzf $BACKUP_DIR/code_$BACKUP_DATE.tar.gz -C $APP_DIR
        echo "代码恢复完成"
    else
        echo "代码备份文件不存在: $BACKUP_DIR/code_$BACKUP_DATE.tar.gz"
    fi
}

# 恢复配置文件
restore_config() {
    if [ -f "$BACKUP_DIR/config_$BACKUP_DATE.tar.gz" ]; then
        tar -xzf $BACKUP_DIR/config_$BACKUP_DATE.tar.gz -C /
        echo "配置恢复完成"
    else
        echo "配置备份文件不存在: $BACKUP_DIR/config_$BACKUP_DATE.tar.gz"
    fi
}

# 恢复日志
restore_logs() {
    if [ -f "$BACKUP_DIR/logs_$BACKUP_DATE.tar.gz" ]; then
        tar -xzf $BACKUP_DIR/logs_$BACKUP_DATE.tar.gz -C $APP_DIR
        echo "日志恢复完成"
    fi
}

# 重新安装依赖
reinstall_dependencies() {
    cd $APP_DIR
    npm ci --production
    cd main-app
    npm ci --production
    cd ..
    echo "依赖重新安装完成"
}

# 启动服务
start_services() {
    pm2 start ecosystem.config.js
    sudo systemctl start nginx
    echo "服务启动完成"
}

# 执行恢复
restore_code
restore_config
restore_logs
reinstall_dependencies
start_services

echo "恢复完成: $BACKUP_DATE"
```

### 升级维护流程

#### 应用升级

**创建升级脚本**:
```bash
# 创建升级脚本
nano scripts/upgrade.sh
```

**升级脚本内容**:
```bash
#!/bin/bash

BACKUP_DIR="/opt/backups/freqchip-web-burn"
APP_DIR="/opt/freqchip-web-burn"
DATE=$(date +%Y%m%d_%H%M%S)

# 升级前备份
echo "执行升级前备份..."
./scripts/backup.sh

# 获取最新代码
echo "获取最新代码..."
cd $APP_DIR
git fetch origin
git checkout main
git pull origin main

# 更新依赖
echo "更新应用依赖..."
npm ci --production
cd main-app
npm ci --production
cd ..

# 数据库迁移（如果需要）
# npm run migrate

# 重启服务
echo "重启应用服务..."
pm2 reload freqchip-web-burn

# 验证升级
echo "验证升级结果..."
sleep 10
if curl -f http://localhost:3000/health > /dev/null 2>&1; then
    echo "✅ 升级成功"
else
    echo "❌ 升级失败，执行回滚..."
    ./scripts/restore.sh $DATE
    exit 1
fi

echo "升级完成"
```

#### 安全更新

**系统安全更新**:
```bash
# 创建安全更新脚本
nano scripts/security-update.sh
```

**安全更新脚本**:
```bash
#!/bin/bash

echo "执行系统安全更新..."

# 更新系统包
sudo apt-get update
sudo apt-get upgrade -y

# 更新Node.js
sudo n latest

# 更新npm包
npm audit fix
cd main-app && npm audit fix && cd ..

# 更新SSL证书
sudo certbot renew

# 重启服务
sudo systemctl restart nginx
pm2 restart freqchip-web-burn

echo "安全更新完成"
```

---

## 🔒 安全规范和最佳实践

### 安全配置基线

#### 系统安全

**用户权限管理**:
```bash
# 禁用root登录
sudo nano /etc/ssh/sshd_config
# PermitRootLogin no

# 使用密钥认证
# PasswordAuthentication no

# 重启SSH服务
sudo systemctl restart sshd
```

**系统加固**:
```bash
# 安装fail2ban
sudo apt-get install -y fail2ban

# 配置fail2ban
sudo nano /etc/fail2ban/jail.local
```

**fail2ban配置**:
```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true
port = ssh
logpath = /var/log/auth.log

[nginx-http-auth]
enabled = true
filter = nginx-http-auth
logpath = /var/log/nginx/error.log
```

#### 应用安全

**环境变量安全**:
```bash
# 设置文件权限
chmod 600 .env.production
chown freqchip:freqchip .env.production

# 使用密钥管理工具
npm install -g dotenv-vault
```

**HTTPS强制**:
```nginx
# Nginx配置中强制HTTPS
if ($scheme != "https") {
    return 301 https://$host$request_uri;
}
```

**CSP头部配置**:
```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' wss://www.gumpyang.com.cn; frame-ancestors 'none';";
```

#### 网络安全

**防火墙规则**:
```bash
# 仅允许必要的端口
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable
```

**IP白名单**:
```nginx
# 限制管理界面访问
location /admin {
    allow 192.168.1.0/24;
    allow 10.0.0.0/8;
    deny all;
    proxy_pass http://freqchip_backend;
}
```

### 权限管理

#### 应用权限

**文件权限设置**:
```bash
# 应用目录权限
sudo find /opt/freqchip-web-burn -type d -exec chmod 755 {} \;
sudo find /opt/freqchip-web-burn -type f -exec chmod 644 {} \;

# 配置文件权限
chmod 600 .env.production
chmod 600 ecosystem.config.js

# 脚本权限
chmod 755 scripts/*.sh
```

**服务用户权限**:
```bash
# 创建专用用户
sudo useradd -r -s /bin/false freqchip-app

# 设置目录所有权
sudo chown -R freqchip-app:freqchip-app /opt/freqchip-web-burn
```

#### 数据库权限

**数据库用户权限**:
```sql
-- 创建应用专用用户
CREATE USER 'freqchip_app'@'localhost' IDENTIFIED BY 'strong_password';

-- 仅授予必要权限
GRANT SELECT, INSERT, UPDATE, DELETE ON freqchip_db.* TO 'freqchip_app'@'localhost';

-- 定期审查权限
SHOW GRANTS FOR 'freqchip_app'@'localhost';
```

### 合规性要求

#### 数据保护

**敏感数据加密**:
```bash
# 使用加密存储敏感配置
npm install -g node-env-file

# 创建加密配置
node -e "require('crypto').randomBytes(32).toString('hex')"
```

**日志脱敏**:
```javascript
// 在应用中实现日志脱敏
function sanitizeLogData(data) {
    return data.replace(/password["\s:]+["\s]*[^"\\s}]+/gi, 'password":"***');
}
```

#### 审计要求

**操作日志记录**:
```javascript
// 实现操作审计
function auditLog(action, user, resource, result) {
    const logEntry = {
        timestamp: new Date().toISOString(),
        action: action,
        user: user,
        resource: resource,
        result: result,
        ip: req.ip
    };

    logger.info('AUDIT', logEntry);
}
```

**访问日志分析**:
```bash
# 分析访问模式
awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -nr
```

### 安全监控

#### 入侵检测

**安装OSSEC**:
```bash
# 安装OSSEC HIDS
wget https://github.com/ossec/ossec-hids/archive/3.6.0.tar.gz
tar -xzf 3.6.0.tar.gz
cd ossec-hids-3.6.0
sudo ./install.sh
```

**配置入侵检测规则**:
```xml
<!-- OSSEC规则配置 -->
<rule id="100001" level="12">
    <if_sid>5710</if_sid>
    <match>failed|invalid</match>
    <description>Multiple failed login attempts.</description>
    <group>authentication_failures,</group>
</rule>
```

#### 漏洞扫描

**定期安全扫描**:
```bash
# 使用npm audit
npm audit

# 使用lynis进行系统扫描
sudo apt-get install -y lynis
sudo lynis audit system
```

**依赖漏洞检查**:
```bash
# 使用Snyk检查依赖漏洞
npm install -g snyk
snyk test
```

### 应急响应

#### 安全事件响应

**创建应急响应脚本**:
```bash
# 创建应急响应脚本
nano scripts/emergency-response.sh
```

**应急响应脚本**:
```bash
#!/bin/bash

INCIDENT_DATE=$(date +%Y%m%d_%H%M%S)
LOG_FILE="/var/log/emergency-response.log"

# 记录事件
log_incident() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" >> $LOG_FILE
}

# 隔离受影响系统
isolate_system() {
    log_incident "系统隔离开始"

    # 停止应用服务
    pm2 stop freqchip-web-burn
    sudo systemctl stop nginx

    # 断开网络连接（谨慎使用）
    # sudo iptables -A INPUT -j DROP
    # sudo iptables -A OUTPUT -j DROP

    log_incident "系统隔离完成"
}

# 收集证据
collect_evidence() {
    log_incident "开始收集证据"

    EVIDENCE_DIR="/opt/evidence/$INCIDENT_DATE"
    mkdir -p $EVIDENCE_DIR

    # 复制日志文件
    cp -r /opt/freqchip-web-burn/logs/ $EVIDENCE_DIR/
    cp /var/log/nginx/*.log $EVIDENCE_DIR/

    # 收集系统信息
    ps aux > $EVIDENCE_DIR/processes.txt
    netstat -tlnp > $EVIDENCE_DIR/network.txt

    # 创建磁盘镜像（生产环境）
    # dd if=/dev/sda of=$EVIDENCE_DIR/disk.img bs=4M

    log_incident "证据收集完成"
}

# 通知安全团队
notify_team() {
    log_incident "通知安全团队"
    # 发送邮件或短信通知
    # mail -s "安全事件响应" security-team@example.com < $LOG_FILE
}

# 执行应急响应
isolate_system
collect_evidence
notify_team

echo "应急响应流程完成，详情请查看: $LOG_FILE"
```

#### 恢复验证

**恢复后验证清单**:
```bash
# 创建恢复验证脚本
nano scripts/post-incident-verify.sh
```

**验证脚本**:
```bash
#!/bin/bash

echo "开始恢复后验证..."

# 服务状态检查
if ! pm2 status | grep -q "freqchip-web-burn.*online"; then
    echo "❌ 应用服务未正常运行"
    exit 1
fi

# 网络连通性检查
if ! curl -f http://localhost:3000/health > /dev/null 2>&1; then
    echo "❌ 应用健康检查失败"
    exit 1
fi

# SSL证书检查
if ! curl -I https://www.gumpyang.com.cn 2>/dev/null | grep -q "200 OK"; then
    echo "❌ HTTPS访问异常"
    exit 1
fi

# 数据完整性检查
# 在此处添加数据完整性检查逻辑

echo "✅ 恢复验证通过"
```

---

## 📋 部署检查清单

### 环境准备检查

- [ ] 操作系统版本符合要求
- [ ] 系统时间同步正确
- [ ] 网络连通性正常
- [ ] 防火墙规则配置完成
- [ ] 用户权限设置正确
- [ ] 系统资源充足（CPU、内存、磁盘）

### 应用部署检查

- [ ] Node.js环境安装正确
- [ ] 项目代码部署完成
- [ ] 依赖包安装成功
- [ ] 环境变量配置正确
- [ ] PM2进程管理配置完成
- [ ] 应用服务启动成功

### 网络配置检查

- [ ] SSL证书申请成功
- [ ] Nginx配置文件正确
- [ ] 反向代理工作正常
- [ ] FRP内网穿透配置完成
- [ ] 域名解析正确
- [ ] 公网访问测试通过

### 安全配置检查

- [ ] 系统安全加固完成
- [ ] 用户权限最小化
- [ ] 防火墙规则限制
- [ ] 日志记录配置完成
- [ ] 监控系统部署完成
- [ ] 备份策略实施

### 运维准备检查

- [ ] 监控系统配置完成
- [ ] 日志分析脚本就绪
- [ ] 备份恢复流程测试
- [ ] 应急响应脚本准备
- [ ] 升级维护流程文档
- [ ] 运维手册更新

---

## 📞 技术支持和维护

### 支持联系方式

- **技术负责人**: [姓名] - [邮箱] - [电话]
- **运维团队**: [邮箱] - [电话]
- **紧急响应**: [24小时热线]

### 维护时间窗口

- **常规维护**: 每周日 02:00-06:00
- **紧急维护**: 24/7支持
- **版本升级**: 提前1周通知

### 文档维护

- **更新周期**: 季度更新或重大变更时
- **版本管理**: Git版本控制
- **变更记录**: CHANGELOG.md维护

---

**文档版本**: v1.0.0
**最后更新**: 2025-11-18
**下次审查**: 2026-02-18
**维护负责人**: 运维团队