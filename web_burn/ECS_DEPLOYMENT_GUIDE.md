# ECS服务器部署指南

## 概述
本文档指导如何在阿里云ECS服务器上配置Nginx反向代理和FRP服务端，实现FreqChip Web烧录工具的外网访问。

## 前置条件
- 阿里云ECS服务器（已配置好）
- 域名：www.gumpyang.com.cn（已解析到ECS）
- SSL证书：Let's Encrypt证书已安装
- FRP服务端已运行在端口7000

## 部署步骤

### 1. 更新Nginx配置

#### 1.1 上传Nginx配置文件
将本地的 `ecs_nginx_web_burn.conf` 上传到ECS服务器：

```bash
# 在ECS服务器上执行
sudo cp ecs_nginx_web_burn.conf /etc/nginx/sites-available/web-burn
sudo ln -s /etc/nginx/sites-available/web-burn /etc/nginx/sites-enabled/
```

#### 1.2 测试Nginx配置
```bash
sudo nginx -t
```

#### 1.3 重新加载Nginx配置
```bash
sudo systemctl reload nginx
```

### 2. 配置FRP服务端

FRP服务端配置文件通常位于 `/etc/frp/frps.toml`，确保包含以下配置：

```toml
[common]
# FRP服务端口
bind_port = 7000

# 认证配置
authentication_method = "token"
token = "your_secure_token_here"

# 日志配置
log_file = "/var/log/frp/frps.log"
log_level = "info"
log_max_days = 7

# 管理面板（可选）
web_port = 7500
web_user = admin
web_pwd = admin123

# 连接池配置
max_pool_count = 50

# 端口映射配置已通过客户端动态创建
```

### 3. 客户端配置信息

在WSL2中，需要更新FRP客户端配置文件 `frp/frpc.toml`：

```toml
[common]
# 替换为实际的ECS公网IP
server_addr = "YOUR_ECS_PUBLIC_IP"
server_port = 7000

authentication_method = "token"
# 替换为实际的token
token = "YOUR_SECURE_TOKEN_HERE"

# Vue3主应用代理
[web_burn_main]
type = "tcp"
local_ip = "127.0.0.1"
local_port = 3000
remote_port = 6000
use_compression = true

# 烧录工具代理
[web_burn_tools]
type = "tcp"
local_ip = "127.0.0.1"
local_port = 8082
remote_port = 6001
use_compression = true
```

### 4. 防火墙配置

确保ECS服务器防火墙允许以下端口：

```bash
# 开放必要端口
sudo ufw allow 22/tcp      # SSH
sudo ufw allow 80/tcp      # HTTP
sudo ufw allow 443/tcp     # HTTPS
sudo ufw allow 7000/tcp    # FRP服务端
sudo ufw allow 6000/tcp    # FRP映射-主应用
sudo ufw allow 6001/tcp    # FRP映射-烧录工具
sudo ufw allow 7500/tcp    # FRP管理面板（可选）
```

### 5. 验证部署

#### 5.1 检查FRP连接
在WSL2中启动FRP客户端：
```bash
cd /path/to/project/frp
./frpc-wsl.sh
```

检查FRP连接状态：
```bash
# 在ECS服务器上
sudo netstat -tlnp | grep -E ':(6000|6001)'

# 查看FRP日志
sudo tail -f /var/log/frp/frps.log
```

#### 5.2 检查Nginx状态
```bash
# 检查Nginx状态
sudo systemctl status nginx

# 查看访问日志
sudo tail -f /var/log/nginx/web_burn_access.log

# 查看错误日志
sudo tail -f /var/log/nginx/web_burn_error.log
```

#### 5.3 外网访问测试
- **主应用**: https://www.gumpyang.com.cn/webserialburn/
- **烧录工具**: https://www.gumpyang.com.cn/webserialburn/devburntools

## 端口映射说明

```
外网访问                              ECS内网                      WSL2本地
https://www.gumpyang.com.cn/     →    Nginx:443     →    FRP:7000     →    localhost:3000 (Vue3主应用)
https://.../devburntools          →    Nginx:443     →    FRP:7001     →    localhost:8082 (烧录工具)
```

## 故障排查

### 1. FRP连接问题
- 检查ECS防火墙是否开放7000端口
- 验证FRP服务端是否正常运行
- 确认token配置是否正确

### 2. Nginx代理问题
- 检查Nginx配置语法：`sudo nginx -t`
- 查看Nginx错误日志：`sudo journalctl -u nginx`
- 验证后端服务是否可访问：`curl http://127.0.0.1:6000`

### 3. SSL证书问题
- 检查证书路径：`ls -la /etc/letsencrypt/live/gumpyang.com.cn/`
- 验证证书有效性：`openssl x509 -in /etc/letsencrypt/live/gumpyang.com.cn/cert.pem -text -noout`

### 4. 域名解析问题
- 检查DNS解析：`nslookup www.gumpyang.com.cn`
- 确认域名指向ECS公网IP

## 监控和维护

### 1. 日志监控
定期检查以下日志文件：
- `/var/log/nginx/web_burn_access.log`
- `/var/log/nginx/web_burn_error.log`
- `/var/log/frp/frps.log`

### 2. 服务状态检查
```bash
# 检查服务状态
sudo systemctl status nginx
sudo systemctl status frpc  # 如果使用systemd管理

# 检查端口监听
sudo netstat -tlnp | grep -E ':(443|7000|6000|6001)'
```

### 3. 性能监控
使用`htop`或`top`监控系统资源使用情况，确保服务稳定运行。

## 安全建议

1. **定期更新**：保持系统和Nginx为最新版本
2. **日志轮转**：配置日志轮转避免磁盘空间耗尽
3. **访问控制**：考虑限制FRP管理面板的访问IP
4. **SSL证书**：确保Let's Encrypt证书自动续期
5. **备份策略**：定期备份配置文件和SSL证书

## 联系信息

如遇到问题，请检查：
1. 本地服务是否正常运行（端口3000和8082）
2. FRP客户端连接状态
3. ECS服务器防火墙和安全组配置
4. Nginx配置和日志