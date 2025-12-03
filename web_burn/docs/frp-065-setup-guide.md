# FRP 0.65.0 版本配置指南

## 概述
本指南适用于FRP 0.65.0版本的服务端和客户端配置，解决了之前版本兼容性问题。

## 版本差异说明

### 主要变化（从0.27.1到0.65.0）
1. **认证方式简化**: 0.65.0版本主要使用`token`认证，不再支持复杂的`authentication_method`
2. **配置语法标准化**: 采用更简洁的TOML语法
3. **代理配置格式**: 使用`[[proxies]]`数组格式定义多个代理

## 配置文件部署

### 1. ECS服务端配置

将 `frps_065_0_simple.toml` 上传到ECS服务器：

```bash
# 在ECS服务器上执行
sudo cp frps_065_0_simple.toml /etc/frp/frps.toml
sudo systemctl restart frps
```

### 2. WSL2客户端配置

将 `frpc_065_0_simple.toml` 复制到WSL2：

```bash
# 在WSL2中执行
cp /mnt/c/Users/gumpy/work/freqchip_sz/tools/projects/webtools_spec/web_burn/docs/frpc_065_0_simple.toml ~/frpc.toml
cd ~
frpc -c frpc.toml
```

## 关键配置说明

### 服务端配置要点
- `bind_port = 7000`: FRP服务监听端口
- `token = "freqchip_2024_token": 认证令牌，必须与客户端一致
- `log_file = "/var/log/frp/frps.log": 日志文件路径

### 客户端配置要点
- `server_addr = "39.108.67.23": ECS服务器IP
- `server_port = 7000`: 连接服务端的端口
- `token = "freqchip_2024_token": 必须与服务端一致
- `local_port = 3000`: 本地Vue3应用端口
- `remote_port = 6001`: 映射到ECS的端口

## 验证步骤

### 1. 检查FRP版本
```bash
# 确认版本
frps --version
frpc --version
```

### 2. 测试连接
```bash
# 启动客户端后查看日志
tail -f /tmp/frpc.log
```

### 3. 验证端口映射
```bash
# 在ECS服务器上检查端口
sudo netstat -tlnp | grep 6001
```

## 故障排查

### 常见错误及解决方案

1. **"json: unknown field"错误**
   - 原因: 配置文件格式与FRP版本不匹配
   - 解决: 使用对应版本的配置文件

2. **连接超时**
   - 检查ECS防火墙是否开放7000端口
   - 确认token配置一致

3. **端口冲突**
   - 确认本地3000端口未被占用
   - 确认ECS上6001端口可用

## 网络架构图

```
用户浏览器 → ECS服务器(443) → Nginx反向代理 → FRP(6001) → WSL2本地(3000)
                                ↓
                         https://www.gumpyang.com.cn/webserialburn
```

## 安全建议

1. **定期更新FRP版本**到最新稳定版
2. **修改默认token**为更复杂的字符串
3. **限制FRP管理面板**的访问IP
4. **监控日志文件**及时发现异常

## 下一步操作

配置完成后：
1. 启动Vue3应用 (端口3000)
2. 启动FRP客户端
3. 测试外网访问: https://www.gumpyang.com.cn/webserialburn
4. 验证烧录工具: https://www.gumpyang.com.cn/webserialburn/devburntools