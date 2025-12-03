# 现在需要通过 frp 隧道进行 WSL2 部署

- 前端 vue3 代码在 @.freq_uart_download 目录下
- WSL2 使用 ssh -p 1022 arch-wsl 不需要登录密码
- 可以使用 mcp 的 chrome-devtools 插件进行调试
- 现在 frp 可以连接

# ECS服务器

- ECS服务器上已经安装了frp服务，frp端口是17080
- 要求 frp 配置中的端口不要变了
- 地址在 www.gumpyang.com.cn
- 需要在 https://www.gumpyang.com.cn/webserialburn/ 访问
- 现在我认为 nginx 已经部署成功

## frps 配置文件

```toml
bindPort = 17080


vhostHTTPPort = 6001
```
## nginx 配置文件
```nginx
# HTTP重定向到HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name gumpyang.com.cn www.gumpyang.com.cn;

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
    server_name gumpyang.com.cn www.gumpyang.com.cn;

    # SSL证书配置
    ssl_certificate /etc/letsencrypt/live/gumpyang.com.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gumpyang.com.cn/privkey.pem;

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
        # proxy_pass http://127.0.0.1:6001;
        proxy_pass http://127.0.0.1:6001/webserialburn/;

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

## frpc 配置文件
```toml
serverAddr = "www.gumpyang.com.cn"
serverPort = 17080

[[proxies]]
name = "wsl-sz-web"
type = "http"
localPort = 3000
# localPort = 5177
customDomains = ["www.gumpyang.com.cn"]
```

 [[proxies]]
  name = "wsl-sz-web"
  type = "tcp"
  localIP = "127.0.0.1"
  localPort = 3000
  remotePort = 6001
