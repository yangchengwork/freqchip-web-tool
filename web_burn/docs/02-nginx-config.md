# Nginx配置指南

## 概述

本文档介绍如何在阿里云ECS上配置Nginx,实现HTTPS加密和反向代理,将请求转发到本地开发环境或生产服务器。

## 基础Nginx配置

### 创建站点配置文件

```bash
sudo nano /etc/nginx/sites-available/web-burn
```

或CentOS系统:

```bash
sudo nano /etc/nginx/conf.d/web-burn.conf
```

### HTTPS + 反向代理配置

```nginx
# HTTP重定向到HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name yourdomain.com www.yourdomain.com;
    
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
    server_name yourdomain.com www.yourdomain.com;

    # SSL证书配置
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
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
        # 代理到frp映射的本地端口,并去除路径前缀
        proxy_pass http://127.0.0.1:6000/;
        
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
    
    # 烧录工具静态资源路径
    location ~* ^/webserialburn/.*\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf)$ {
        proxy_pass http://127.0.0.1:6000;
        proxy_set_header Host $host;
        expires 7d;
        add_header Cache-Control "public, immutable";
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

### 启用站点配置

Ubuntu/Debian系统:

```bash
# 创建软链接
sudo ln -s /etc/nginx/sites-available/web-burn /etc/nginx/sites-enabled/

# 删除默认站点(可选)
sudo rm /etc/nginx/sites-enabled/default
```

CentOS系统配置文件直接在`conf.d`目录,无需额外操作。

## 测试和重启Nginx

### 检查配置语法

```bash
sudo nginx -t
```

期望输出:

```
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

### 重启Nginx

```bash
sudo systemctl restart nginx
```

### 查看Nginx状态

```bash
sudo systemctl status nginx
```

## 高级配置

### 1. 请求体大小限制

烧录固件文件可能较大,调整上传限制:

```nginx
server {
    # ...
    client_max_body_size 100M;
    # ...
}
```

### 2. 速率限制

防止滥用:

```nginx
# 在http块中定义限流区域
http {
    limit_req_zone $binary_remote_addr zone=burn_limit:10m rate=10r/s;
    
    server {
        # ...
        location / {
            limit_req zone=burn_limit burst=20 nodelay;
            # ...
        }
    }
}
```

### 3. IP白名单

仅允许特定IP访问烧录工具:

```nginx
server {
    # ...
    location /webserialburn/ {
        allow 192.168.1.0/24;    # 允许内网
        allow 1.2.3.4;           # 允许特定IP
        deny all;                # 拒绝其他
        
        proxy_pass http://127.0.0.1:6000/;
    }
}
```

### 4. Basic认证

添加HTTP基础认证:

```bash
# 安装工具
sudo apt install apache2-utils

# 创建密码文件
sudo htpasswd -c /etc/nginx/.htpasswd admin

# 添加更多用户
sudo htpasswd /etc/nginx/.htpasswd user2
```

配置Nginx:

```nginx
location /webserialburn/ {
    auth_basic "Restricted Access";
    auth_basic_user_file /etc/nginx/.htpasswd;
    
    proxy_pass http://127.0.0.1:6000/;
}
```

### 5. CORS配置

如需跨域访问:

```nginx
location /webserialburn/ {
    # CORS headers
    add_header Access-Control-Allow-Origin *;
    add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS";
    add_header Access-Control-Allow-Headers "Authorization, Content-Type";
    
    # 处理OPTIONS预检请求
    if ($request_method = OPTIONS) {
        return 204;
    }
    
    proxy_pass http://127.0.0.1:6000/;
}
```

## 日志管理

### 查看访问日志

```bash
tail -f /var/log/nginx/web-burn-access.log
```

### 查看错误日志

```bash
tail -f /var/log/nginx/web-burn-error.log
```

### 日志轮转配置

创建`/etc/logrotate.d/web-burn`:

```
/var/log/nginx/web-burn-*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 www-data adm
    sharedscripts
    postrotate
        [ -f /var/run/nginx.pid ] && kill -USR1 `cat /var/run/nginx.pid`
    endscript
}
```

## 性能优化

### 启用Gzip压缩

在`/etc/nginx/nginx.conf`的http块中:

```nginx
http {
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript 
               application/json application/javascript application/xml+rss;
    gzip_disable "msie6";
}
```

### 连接优化

```nginx
http {
    keepalive_timeout 65;
    keepalive_requests 100;
}
```

## 故障排查

### 1. 502 Bad Gateway

**原因**: 后端服务未启动或端口不通

**检查**:

```bash
# 检查frp是否运行
ps aux | grep frpc

# 检查端口监听
netstat -tlnp | grep 6000

# 测试本地连接
curl http://127.0.0.1:6000
```

### 2. 504 Gateway Timeout

**原因**: 后端响应超时

**解决**: 增加超时时间

```nginx
proxy_read_timeout 600s;
```

### 3. 413 Request Entity Too Large

**原因**: 上传文件过大

**解决**: 增加限制

```nginx
client_max_body_size 200M;
```

### 4. SSL证书错误

**检查证书**:

```bash
sudo openssl x509 -in /etc/letsencrypt/live/yourdomain.com/cert.pem -text -noout
```

**续期证书**:

```bash
sudo certbot renew
sudo systemctl reload nginx
```

## 安全加固

### 1. 隐藏Nginx版本

在`/etc/nginx/nginx.conf`:

```nginx
http {
    server_tokens off;
}
```

### 2. 添加安全头

```nginx
server {
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
}
```

### 3. 限制请求方法

```nginx
location /webserialburn/ {
    limit_except GET POST PUT DELETE {
        deny all;
    }
    
    proxy_pass http://127.0.0.1:6000/;
}
```

## 下一步

Nginx配置完成后,请参考:
- [内网穿透配置](./03-frp-setup.md) - 配置frp连接ECS和本地环境
- [部署架构说明](./04-deployment-architecture.md) - 完整部署流程
