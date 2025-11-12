# Let's Encrypt SSL证书申请指南

## 概述

本文档介绍如何在阿里云ECS服务器上使用Let's Encrypt申请免费SSL证书,用于FreqChip Web烧录工具的HTTPS加密通信。

## 前置条件

1. 一台阿里云ECS服务器(公网IP)
2. 已备案的域名
3. 域名DNS解析已指向ECS公网IP
4. ECS安全组已开放80和443端口

## 安全组配置

登录阿里云控制台,为ECS实例配置安全组规则:

| 协议 | 端口 | 授权对象 | 说明 |
|------|------|----------|------|
| TCP  | 80   | 0.0.0.0/0 | HTTP访问,用于证书验证 |
| TCP  | 443  | 0.0.0.0/0 | HTTPS访问 |
| TCP  | 7000 | 0.0.0.0/0 | frp服务端口(内网穿透) |

## 域名DNS配置

在域名服务商控制台添加A记录:

```
主机记录: @
记录类型: A
记录值: <ECS公网IP>
TTL: 600
```

如需www子域名:

```
主机记录: www
记录类型: A
记录值: <ECS公网IP>
TTL: 600
```

验证DNS解析:

```bash
ping yourdomain.com
```

## 安装Nginx和Certbot

### Ubuntu/Debian系统

```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx

# 启动Nginx
sudo systemctl start nginx
sudo systemctl enable nginx
```

### CentOS/RHEL系统

```bash
sudo yum install -y epel-release
sudo yum install -y nginx certbot python3-certbot-nginx

# 启动Nginx
sudo systemctl start nginx
sudo systemctl enable nginx
```

## 申请SSL证书

### 方法一: standalone模式(推荐首次申请)

需要临时停止Nginx服务:

```bash
# 停止Nginx
sudo systemctl stop nginx

# 申请证书
sudo certbot certonly --standalone \
  -d yourdomain.com \
  -d www.yourdomain.com \
  --email your-email@example.com \
  --agree-tos \
  --no-eff-email

# 重启Nginx
sudo systemctl start nginx
```

### 方法二: webroot模式(Nginx运行中)

```bash
# 确保Nginx已配置默认网站根目录
sudo certbot certonly --webroot \
  -w /var/www/html \
  -d yourdomain.com \
  -d www.yourdomain.com \
  --email your-email@example.com \
  --agree-tos \
  --no-eff-email
```

### 方法三: nginx插件(自动配置)

```bash
sudo certbot --nginx \
  -d yourdomain.com \
  -d www.yourdomain.com \
  --email your-email@example.com \
  --agree-tos \
  --no-eff-email
```

## 证书文件位置

申请成功后,证书文件保存在:

```
/etc/letsencrypt/live/yourdomain.com/
├── fullchain.pem       # 完整证书链(用于nginx配置)
├── privkey.pem         # 私钥(用于nginx配置)
├── cert.pem            # 域名证书
└── chain.pem           # 中间证书
```

## 查看证书信息

```bash
sudo certbot certificates
```

输出示例:

```
Certificate Name: yourdomain.com
  Domains: yourdomain.com www.yourdomain.com
  Expiry Date: 2025-02-08 12:00:00+00:00 (VALID: 89 days)
  Certificate Path: /etc/letsencrypt/live/yourdomain.com/fullchain.pem
  Private Key Path: /etc/letsencrypt/live/yourdomain.com/privkey.pem
```

## 证书自动续期

Let's Encrypt证书有效期为90天,需要定期续期。

### 测试续期

```bash
sudo certbot renew --dry-run
```

### 配置自动续期

Certbot安装后会自动创建systemd timer,检查:

```bash
sudo systemctl status certbot.timer
```

手动添加cron任务(可选):

```bash
sudo crontab -e
```

添加以下内容:

```cron
# 每月1号凌晨2点检查并续期证书
0 2 1 * * certbot renew --quiet --post-hook "systemctl reload nginx"
```

## 常见问题

### 1. 证书申请失败

**错误**: `Failed to connect to host for ACME challenge`

**解决**:
- 检查ECS安全组是否开放80端口
- 检查DNS解析是否正确
- 确认域名已正确指向ECS公网IP

### 2. 端口被占用

**错误**: `Problem binding to port 80`

**解决**:
```bash
# 查看80端口占用
sudo netstat -tlnp | grep :80

# 停止占用进程
sudo systemctl stop nginx
```

### 3. 证书续期失败

**解决**:
```bash
# 手动强制续期
sudo certbot renew --force-renewal
```

## 下一步

证书申请成功后,请参考以下文档:
- [Nginx配置指南](./02-nginx-config.md) - 配置HTTPS和反向代理
- [内网穿透配置](./03-frp-setup.md) - 连接ECS和本地开发环境
