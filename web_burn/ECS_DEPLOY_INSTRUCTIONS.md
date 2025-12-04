# ECS服务器Nginx配置部署说明

## 问题描述
网站 www.gumpyang.com.cn/webserialburn 在修改后无法访问，需要更新Nginx配置文件。

## 修复内容
已修复 ecs_nginx_web_burn.conf 文件中的端口配置：
- web_burn_main_backend: 3000 → 6001
- web_burn_tools_backend: 8082 → 6002

## 部署步骤

### 1. 备份当前配置
```bash
# 在ECS服务器上执行
sudo cp /etc/nginx/sites-available/web-burn /etc/nginx/sites-available/web-burn.backup.$(date +%Y%m%d_%H%M%S)
```

### 2. 上传新配置文件
将修复后的 ecs_nginx_web_burn.conf 文件上传到ECS服务器的 `/tmp/` 目录

### 3. 替换Nginx配置
```bash
# 在ECS服务器上执行
sudo cp /tmp/ecs_nginx_web_burn.conf /etc/nginx/sites-available/web-burn
```

### 4. 测试Nginx配置
```bash
# 在ECS服务器上执行
sudo nginx -t
```
如果显示 "syntax is ok" 和 "test is successful"，说明配置正确。

### 5. 重载Nginx配置
```bash
# 在ECS服务器上执行
sudo nginx -s reload
```

### 6. 验证服务状态
```bash
# 检查Nginx状态
sudo systemctl status nginx

# 检查端口监听
sudo netstat -tlnp | grep -E ":(80|443|6001|6002)"
```

## 验证网站访问
配置更新后，访问以下URL进行测试：

1. **主网站**: https://www.gumpyang.com.cn/webserialburn/
2. **开发烧录工具**: https://www.gumpyang.com.cn/webserialburn/devburntools

## 如果仍有问题

### 检查FRP隧道状态
```bash
# 在ECS服务器上执行
sudo systemctl status frps
sudo journalctl -u frps -f
```

### 检查WSL2连接
```bash
# 在本地执行
ssh -p 1022 arch-wsl "curl -I http://localhost:3000"
ssh -p 1022 arch-wsl "curl -I http://localhost:8082"
```

### 检查防火墙
```bash
# 在ECS服务器上执行
sudo ufw status
sudo iptables -L -n | grep -E "(6001|6002)"
```

## 回滚方案
如果新配置有问题，可以快速回滚：
```bash
# 在ECS服务器上执行
sudo cp /etc/nginx/sites-available/web-burn.backup.* /etc/nginx/sites-available/web-burn
sudo nginx -t
sudo nginx -s reload
```