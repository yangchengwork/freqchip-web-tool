# 内网穿透配置指南(FRP)

## 概述

由于本地开发环境(Windows 11)或生产服务器可能在内网环境,无法直接被公网访问,需要通过内网穿透技术将阿里云ECS的流量转发到本地。本文档使用frp(Fast Reverse Proxy)实现内网穿透。

## FRP架构说明

```
Internet
   ↓
阿里云ECS (frps服务端 + Nginx)
   ↓ (frp隧道)
本地Windows/Linux (frpc客户端 + Web应用)
```

- **frps**: 运行在ECS上的服务端
- **frpc**: 运行在本地的客户端
- Nginx接收HTTPS请求后,转发到frps映射的本地端口

## ECS服务端配置

### 1. 下载frp

```bash
# 查看最新版本: https://github.com/fatedier/frp/releases
cd /opt
sudo wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz

# 解压
sudo tar -xzf frp_0.52.3_linux_amd64.tar.gz
sudo mv frp_0.52.3_linux_amd64 frp

# 清理
sudo rm frp_0.52.3_linux_amd64.tar.gz
```

### 2. 配置frps服务端

创建配置文件:

```bash
sudo nano /opt/frp/frps.toml
```

基础配置:

```toml
# frps.toml - 服务端配置
[common]
# frp服务端监听端口
bind_port = 7000

# Dashboard配置(可选,用于Web管理)
dashboard_port = 7500
dashboard_user = admin
dashboard_pwd = your_secure_password

# 认证token(客户端需要相同token)
authentication_method = token
token = your_secret_token_here

# 日志配置
log_file = /var/log/frp/frps.log
log_level = info
log_max_days = 7

# 允许的端口范围
allow_ports = 6000-6100
```

高级配置(带安全限制):

```toml
[common]
bind_port = 7000
dashboard_port = 7500
dashboard_user = admin
dashboard_pwd = your_secure_password

authentication_method = token
token = your_secret_token_here

log_file = /var/log/frp/frps.log
log_level = info
log_max_days = 7

# 限制最大连接数
max_pool_count = 50

# 每个客户端的最大连接数
max_ports_per_client = 5

# 心跳检测
heartbeat_timeout = 90

# TLS配置(可选,加密frp通信)
# tls_only = true
```

### 3. 创建日志目录

```bash
sudo mkdir -p /var/log/frp
sudo chown -R root:root /var/log/frp
```

### 4. 配置systemd服务

创建服务文件:

```bash
sudo nano /etc/systemd/system/frps.service
```

内容:

```ini
[Unit]
Description=FRP Server Service
After=network.target

[Service]
Type=simple
User=root
Restart=on-failure
RestartSec=5s
ExecStart=/opt/frp/frps -c /opt/frp/frps.toml
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
```

### 5. 启动frps服务

```bash
# 重载systemd
sudo systemctl daemon-reload

# 启动frps
sudo systemctl start frps

# 设置开机自启
sudo systemctl enable frps

# 查看状态
sudo systemctl status frps

# 查看日志
sudo tail -f /var/log/frp/frps.log
```

### 6. 开放防火墙端口

阿里云安全组添加规则:

| 协议 | 端口 | 授权对象 | 说明 |
|------|------|----------|------|
| TCP  | 7000 | 0.0.0.0/0 | frp服务端口 |
| TCP  | 7500 | 你的IP/32 | frp Dashboard(建议限制IP) |

服务器防火墙(如果启用):

```bash
# Ubuntu/Debian (ufw)
sudo ufw allow 7000/tcp
sudo ufw allow from <your_ip> to any port 7500 proto tcp

# CentOS/RHEL (firewalld)
sudo firewall-cmd --permanent --add-port=7000/tcp
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="<your_ip>" port port="7500" protocol="tcp" accept'
sudo firewall-cmd --reload
```

## 本地客户端配置(Windows)

### 1. 下载frp

访问 https://github.com/fatedier/frp/releases 下载Windows版本,如:

```
frp_0.52.3_windows_amd64.zip
```

解压到:`C:\Program Files\frp\`

### 2. 配置frpc客户端

创建配置文件:`C:\Program Files\frp\frpc.toml`

```toml
# frpc.toml - 客户端配置
[common]
# ECS服务器地址
server_addr = your_ecs_public_ip
server_port = 7000

# 认证token(与服务端一致)
authentication_method = token
token = your_secret_token_here

# 日志配置
log_file = C:\Program Files\frp\logs\frpc.log
log_level = info
log_max_days = 7

# Web烧录工具代理
[web_burn]
type = tcp
local_ip = 127.0.0.1
local_port = 3000              # 本地Web应用端口
remote_port = 6000             # ECS上映射的端口(Nginx反向代理目标)

# 可选: WebSocket代理
[web_burn_ws]
type = tcp
local_ip = 127.0.0.1
local_port = 3001              # 本地WebSocket端口
remote_port = 6001
```

### 3. 创建日志目录

```powershell
mkdir "C:\Program Files\frp\logs"
```

### 4. 测试运行

```powershell
cd "C:\Program Files\frp"
.\frpc.exe -c frpc.toml
```

正常输出示例:

```
[I] [service.go:xxx] [xxx] start proxy success: [web_burn]
```

### 5. 设置为Windows服务(开机自启)

使用NSSM工具:

1. 下载NSSM: https://nssm.cc/download
2. 解压到:`C:\Program Files\nssm\`
3. 以管理员运行PowerShell:

```powershell
cd "C:\Program Files\nssm\win64"

# 安装服务
.\nssm.exe install frpc "C:\Program Files\frp\frpc.exe" "-c" "C:\Program Files\frp\frpc.toml"

# 设置服务描述
.\nssm.exe set frpc Description "FRP Client for Web Burn Tool"

# 设置日志
.\nssm.exe set frpc AppStdout "C:\Program Files\frp\logs\stdout.log"
.\nssm.exe set frpc AppStderr "C:\Program Files\frp\logs\stderr.log"

# 启动服务
.\nssm.exe start frpc

# 设置开机自启
.\nssm.exe set frpc Start SERVICE_AUTO_START
```

管理服务:

```powershell
# 查看状态
.\nssm.exe status frpc

# 停止服务
.\nssm.exe stop frpc

# 重启服务
.\nssm.exe restart frpc

# 卸载服务
.\nssm.exe remove frpc confirm
```

或使用Windows服务管理:

```powershell
# 启动服务
net start frpc

# 停止服务
net stop frpc

# 查看服务状态
sc query frpc
```

## 本地客户端配置(Linux生产环境)

### 1. 下载frp

```bash
cd /opt
sudo wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz
sudo tar -xzf frp_0.52.3_linux_amd64.tar.gz
sudo mv frp_0.52.3_linux_amd64 frpc
sudo rm frp_0.52.3_linux_amd64.tar.gz
```

### 2. 配置frpc

```bash
sudo nano /opt/frpc/frpc.toml
```

```toml
[common]
server_addr = your_ecs_public_ip
server_port = 7000
authentication_method = token
token = your_secret_token_here

log_file = /var/log/frp/frpc.log
log_level = info
log_max_days = 7

[web_burn]
type = tcp
local_ip = 127.0.0.1
local_port = 3000
remote_port = 6000
```

### 3. 创建systemd服务

```bash
sudo nano /etc/systemd/system/frpc.service
```

```ini
[Unit]
Description=FRP Client Service
After=network.target

[Service]
Type=simple
User=root
Restart=on-failure
RestartSec=5s
ExecStart=/opt/frpc/frpc -c /opt/frpc/frpc.toml
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
```

### 4. 启动服务

```bash
sudo mkdir -p /var/log/frp
sudo systemctl daemon-reload
sudo systemctl start frpc
sudo systemctl enable frpc
sudo systemctl status frpc
```

## 验证连接

### 1. 检查frps服务端

```bash
# 查看frps日志
sudo tail -f /var/log/frp/frps.log

# 应该看到客户端连接成功的日志
# [I] [service.go:xxx] client login info: ip [xxx.xxx.xxx.xxx]
# [I] [proxy.go:xxx] [xxx] [web_burn] tcp proxy listen port [6000]
```

### 2. 检查端口监听

ECS上:

```bash
netstat -tlnp | grep 6000
# 应该显示frps在监听6000端口
```

### 3. 测试连接

从ECS本地测试:

```bash
curl http://127.0.0.1:6000
# 如果本地Web应用正在运行,应该返回正常响应
```

### 4. Dashboard查看

浏览器访问:`http://<ECS_IP>:7500`

- 用户名: admin
- 密码: your_secure_password

可以看到所有活动的代理连接。

## 安全建议

### 1. 使用强token

```bash
# 生成随机token
openssl rand -base64 32
```

### 2. 限制Dashboard访问

仅允许特定IP访问7500端口,或使用SSH隧道:

```bash
# 本地通过SSH隧道访问Dashboard
ssh -L 7500:localhost:7500 user@ecs_ip

# 然后在本地浏览器访问
http://localhost:7500
```

### 3. 启用TLS加密

frps配置:

```toml
[common]
tls_only = true
tls_cert_file = /etc/frp/server.crt
tls_key_file = /etc/frp/server.key
```

生成自签名证书:

```bash
sudo mkdir -p /etc/frp
cd /etc/frp
sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout server.key -out server.crt
```

frpc配置:

```toml
[common]
tls_enable = true
```

### 4. 使用白名单

限制只允许特定客户端连接,在frps配置中设置allowed_users。

## 故障排查

### 1. 客户端无法连接

**检查网络**:

```bash
# 测试ECS的7000端口
telnet <ecs_ip> 7000
```

**检查token**:
确保客户端和服务端token一致

**检查防火墙**:
ECS安全组和本地防火墙是否开放

### 2. 连接建立但无法访问

**检查本地应用**:

```bash
# Windows
netstat -ano | findstr :3000

# Linux
netstat -tlnp | grep 3000
```

**检查frpc配置**:
确认local_port和local_ip正确

### 3. 连接频繁断开

**调整心跳**:

frpc.toml:

```toml
[common]
heartbeat_interval = 30
heartbeat_timeout = 90
```

### 4. 查看详细日志

Windows:

```powershell
Get-Content "C:\Program Files\frp\logs\frpc.log" -Tail 50 -Wait
```

Linux:

```bash
tail -f /var/log/frp/frpc.log
```

## 性能优化

### 1. 启用连接池

```toml
[web_burn]
type = tcp
local_ip = 127.0.0.1
local_port = 3000
remote_port = 6000
pool_count = 5              # 连接池大小
```

### 2. 启用压缩

```toml
[web_burn]
type = tcp
local_ip = 127.0.0.1
local_port = 3000
remote_port = 6000
use_compression = true      # 启用压缩
```

### 3. 带宽限制

```toml
[web_burn]
type = tcp
local_ip = 127.0.0.1
local_port = 3000
remote_port = 6000
bandwidth_limit = 10MB      # 限制带宽
```

## 替代方案

如果frp不满足需求,可考虑:

1. **ngrok**: 商业方案,更简单但收费
2. **ZeroTier**: VPN方案,适合点对点
3. **Cloudflare Tunnel**: 免费,但有限制
4. **nps/npc**: 国产开源,功能类似frp

## 下一步

内网穿透配置完成后,请参考:
- [部署架构说明](./04-deployment-architecture.md) - 完整部署流程和架构图
