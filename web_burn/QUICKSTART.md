# FreqChip Web烧录工具 - 快速启动指南

## 在Arch Linux上启动应用

### 1. 启动Node.js服务器

```bash
cd /path/to/web_burn
node server.js
```

或使用npm:
```bash
npm start
```

### 2. 验证本地访问

打开浏览器访问:
```
http://localhost:3000
```

### 3. 通过FRP访问

确保FRP客户端正在运行:
```bash
sudo systemctl status frpc
```

然后通过远程端口访问:
```
http://你的ECS公网IP:6001
```

## 测试步骤

### 本地测试
1. 启动服务器: `node server.js`
2. 浏览器访问: `http://localhost:3000`
3. 点击 "Refresh Status" 按钮
4. 确认状态显示 "Running"

### FRP远程测试
1. 确认FRP配置正确:
   ```toml
   [[proxies]]
   name = "miix-web"
   type = "tcp"
   localIP = "127.0.0.1"
   localPort = 3000
   remotePort = 6001
   ```

2. 启动FRP客户端:
   ```bash
   sudo systemctl restart frpc
   sudo systemctl status frpc
   ```

3. 从外网浏览器访问:
   ```
   http://你的ECS公网IP:6001
   ```

## 故障排查

### 服务器无法启动
```bash
lsof -i :3000
```
如果端口被占用,更换端口或停止占用进程。

### FRP无法连接
```bash
sudo journalctl -u frpc -f
```
查看FRP日志,确认连接状态。

### 防火墙问题
如果启用了防火墙:
```bash
sudo ufw allow 3000/tcp
```

## 项目结构

```
web_burn/
├── server.js           # Node.js HTTP服务器
├── package.json        # 项目配置
├── public/            # 前端静态文件
│   └── index.html     # 主页面
└── QUICKSTART.md      # 本文件
```

## API接口

### GET /
返回主页面

### GET /api/status
返回服务器状态信息
```json
{
  "status": "ok",
  "message": "FreqChip Web Burn Tool is running",
  "timestamp": "2025-11-12T10:00:00.000Z"
}
```

## 下一步

- [ ] 集成Web Serial API
- [ ] 实现芯片烧录功能
- [ ] 添加文件上传功能
- [ ] 实现烧录进度显示

---

**创建日期**: 2025-11-12
