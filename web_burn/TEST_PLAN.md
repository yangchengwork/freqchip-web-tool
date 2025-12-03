# FreqChip Web烧录工具公网访问测试方案

## 1. 测试目标

验证通过公网访问WSL中部署的FreqChip Web烧录工具的完整功能，包括：
1. 从公网环境访问ECS服务器的域名
2. 验证Nginx反向代理配置是否正确
3. 验证FRP隧道是否正常工作
4. 验证Web应用功能是否完整
5. 测试不同网络环境下的访问效果

## 2. 测试环境准备

### 2.1 ECS服务器环境（阿里云）
- 操作系统：Ubuntu 22.04 LTS
- 公网IP：待配置
- 域名：www.gumpyang.com.cn
- 已安装组件：
  - Nginx（配置HTTPS和反向代理）
  - Let's Encrypt SSL证书
  - FRP Server (frps)

### 2.2 本地开发环境（Windows 11 + WSL2）
- Windows 11主机
- WSL2 (Ubuntu 22.04)
- 已安装组件：
  - Node.js >= 18.x
  - FRP Client (frpc)
  - Web应用服务

### 2.3 网络环境
- 稳定的互联网连接
- ECS服务器安全组已开放必要端口（80, 443, 7000）

## 3. 测试步骤

### 3.1 前置检查

#### 3.1.1 ECS服务器检查
1. 检查Nginx服务状态
   ```bash
   sudo systemctl status nginx
   ```
2. 检查FRP Server状态
   ```bash
   sudo systemctl status frps
   ```
3. 检查SSL证书有效性
   ```bash
   sudo certbot certificates
   ```
4. 检查端口监听状态
   ```bash
   netstat -tlnp | grep -E ':(80|443|7000)'
   ```

#### 3.1.2 本地环境检查
1. 检查WSL2中Web应用是否运行
   ```bash
   curl http://localhost:3000/health
   ```
2. 检查FRP Client状态
   ```bash
   # 在WSL2中检查frpc进程
   ps aux | grep frpc
   
   # 或使用管理脚本检查状态
   cd frp/scripts
   ./frpc-wsl.sh status
   ```
3. 检查Windows端口转发配置
   ```cmd
   netsh interface portproxy show v4tov4
   ```

### 3.2 网络连通性测试

#### 3.2.1 DNS解析测试
```bash
nslookup www.gumpyang.com.cn
ping www.gumpyang.com.cn
```

#### 3.2.2 端口连通性测试
```bash
# 从公网测试ECS端口
telnet <ecs_ip> 443
telnet <ecs_ip> 7000
```

### 3.3 功能测试

#### 3.3.1 域名访问测试
1. 访问首页：https://www.gumpyang.com.cn/
2. 访问烧录工具：https://www.gumpyang.com.cn/webserialburn/

#### 3.3.2 API接口测试
1. 状态检查：GET https://www.gumpyang.com.cn/webserialburn/api/status
2. 健康检查：GET https://www.gumpyang.com.cn/webserialburn/health
3. Web Serial支持检查：GET https://www.gumpyang.com.cn/webserialburn/api/webserial-support

#### 3.3.3 静态资源测试
1. CSS文件加载：https://www.gumpyang.com.cn/webserialburn/css/main.css
2. JavaScript文件加载：https://www.gumpyang.com.cn/webserialburn/js/main.js

#### 3.3.4 页面功能测试
1. 主页工具选择功能
2. 开发烧录工具页面访问
3. 编程器烧录工具页面访问

### 3.4 性能测试

#### 3.4.1 响应时间测试
```bash
curl -w "@curl-format.txt" -o /dev/null -s "https://www.gumpyang.com.cn/webserialburn/"
```

#### 3.4.2 并发访问测试
```bash
ab -n 100 -c 10 "https://www.gumpyang.com.cn/webserialburn/health"
```

### 3.5 安全测试

#### 3.5.1 SSL证书验证
```bash
openssl s_client -connect www.gumpyang.com.cn:443 -servername www.gumpyang.com.cn
```

#### 3.5.2 安全头检查
```bash
curl -I "https://www.gumpyang.com.cn/webserialburn/"
```

## 4. 预期结果

### 4.1 网络连通性
- 域名解析正常
- ECS服务器443端口可访问
- ECS服务器7000端口可访问（FRP）

### 4.2 功能验证
- 首页正常显示，返回HTTP 200
- 烧录工具页面正常显示，返回HTTP 200
- API接口返回正确JSON数据
- 静态资源正常加载

### 4.3 性能指标
- 页面加载时间 < 3秒
- API响应时间 < 500ms
- 并发处理能力 > 50 req/s

### 4.4 安全验证
- SSL证书有效且未过期
- 包含必要的安全头信息
- 无明显的安全漏洞

## 5. 测试工具

### 5.1 命令行工具
- curl：HTTP请求测试
- telnet：端口连通性测试
- ping：网络连通性测试
- openssl：SSL证书验证
- ab (Apache Bench)：性能测试

### 5.2 浏览器工具
- Chrome DevTools：网络请求分析
- 浏览器控制台：JavaScript错误检查

## 6. 故障排查指南

### 6.1 无法访问域名
1. 检查DNS解析
2. 检查ECS安全组配置
3. 检查Nginx配置
4. 检查FRP连接状态

### 6.2 502 Bad Gateway错误
1. 检查FRP客户端连接状态
2. 检查本地Web应用是否运行
3. 检查Windows端口转发配置
4. 检查WSL2网络状态

### 6.3 SSL证书错误
1. 检查证书有效性
2. 检查证书路径配置
3. 检查Nginx SSL配置
4. 重新申请证书

### 6.4 页面加载缓慢
1. 检查网络带宽
2. 检查FRP压缩配置
3. 检查服务器资源使用情况
4. 优化静态资源

## 7. 测试报告模板

### 7.1 测试执行记录
| 测试项 | 预期结果 | 实际结果 | 状态 | 备注 |
|--------|----------|----------|------|------|
| DNS解析 | 正常解析 | | | |
| HTTPS访问 | 返回200 | | | |
| API接口 | 返回JSON | | | |
| 静态资源 | 正常加载 | | | |

### 7.2 性能测试结果
| 测试项 | 预期值 | 实际值 | 状态 | 备注 |
|--------|--------|--------|------|------|
| 首页加载时间 | < 3s | | | |
| API响应时间 | < 500ms | | | |
| 并发处理 | > 50 req/s | | | |

### 7.3 安全测试结果
| 测试项 | 预期结果 | 实际结果 | 状态 | 备注 |
|--------|----------|----------|------|------|
| SSL证书 | 有效 | | | |
| 安全头 | 包含 | | | |
| CORS配置 | 正确 | | | |

## 8. 测试执行计划

### 8.1 第一阶段：环境检查（30分钟）
- ECS服务器状态检查
- 本地环境状态检查
- 网络连通性测试

### 8.2 第二阶段：功能测试（60分钟）
- 域名访问测试
- API接口测试
- 页面功能测试

### 8.3 第三阶段：性能测试（30分钟）
- 响应时间测试
- 并发访问测试

### 8.4 第四阶段：安全测试（30分钟）
- SSL证书验证
- 安全头检查

### 8.5 第五阶段：问题修复与验证（60分钟）
- 根据测试结果修复问题
- 重新验证修复效果

## 9. 风险评估

### 9.1 技术风险
- FRP连接不稳定
- WSL2网络配置问题
- SSL证书过期

### 9.2 解决方案
- 准备备用连接方案
- 详细记录配置步骤
- 提前更新SSL证书

## 10. 附录

### 10.1 curl-format.txt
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

### 10.2 测试环境配置清单
- ECS服务器IP：
- 域名：
- FRP Token：
- 本地开发环境IP：