# Arch Linux 开发环境配置指南

## 概述

本文档说明如何在Arch Linux环境下配置FreqChip Web烧录工具的本地开发环境,替代原有的Windows开发环境。

## 系统要求

- Arch Linux (最新滚动发行版)
- 支持USB串口的硬件环境
- 可访问互联网

## 安装步骤

### 1. 安装基础依赖

#### 更新系统
```bash
sudo pacman -Syu
```

#### 安装开发工具
```bash
sudo pacman -S base-devel git vim
```

#### 安装Node.js和npm (如需要Web开发)
```bash
sudo pacman -S nodejs npm
```

#### 安装USB串口驱动
```bash
sudo pacman -S usbutils
sudo pacman -S screen minicom
```

### 2. 配置串口权限

#### 将用户添加到uucp组(Arch Linux下的串口组)
```bash
sudo usermod -aG uucp $USER
```

#### 注销并重新登录使权限生效
```bash
logout
```

#### 验证串口设备
```bash
ls -l /dev/ttyUSB* /dev/ttyACM*
```

预期输出示例:
```
crw-rw---- 1 root uucp 188, 0 11月 12 10:30 /dev/ttyUSB0
```

### 3. 安装FRP客户端

#### 下载FRP
访问 [FRP Releases](https://github.com/fatedier/frp/releases) 下载最新版本:

```bash
cd ~/Downloads
wget https://github.com/fatedier/frp/releases/download/v0.52.3/frp_0.52.3_linux_amd64.tar.gz
tar -xzf frp_0.52.3_linux_amd64.tar.gz
sudo mv frp_0.52.3_linux_amd64 /opt/frp
```

#### 配置FRP客户端
创建配置文件:
```bash
sudo vim /opt/frp/frpc.toml
```

配置内容:
```toml
serverAddr = "你的ECS公网IP"
serverPort = 7000
auth.token = "your_secure_token_here"

[[proxies]]
name = "miix-ssh"
type = "tcp"
localIP = "127.0.0.1"
localPort = 22
remotePort = 6027

[[proxies]]
name = "miix-web"
type = "tcp"
localIP = "127.0.0.1"
localPort = 3000
remotePort = 6001
```

**说明**:
- `miix-ssh`: SSH服务代理,通过TCP类型暴露,访问方式: `ssh -p 6027 user@你的ECS公网IP`
- `miix-web`: Web烧录工具代理,通过TCP类型暴露端口3000到远程端口6001
- **注意**: 配置块必须使用 `[[proxies]]` 格式,不能使用 `[web_burn]` 格式
- **注意**: 字段名区分大小写,必须使用 `localIP` 而非 `localIp`

#### 测试FRP连接
```bash
cd /opt/frp
./frpc -c frpc.toml
```

如果看到类似输出,表示连接成功:
```
[I] [service.go:XXX] login to server success
[I] [proxy_manager.go:XXX] proxy [web_serial_burn] start success
```

### 4. 配置FRP开机自启

#### 创建systemd服务
```bash
sudo vim /etc/systemd/system/frpc.service
```

服务配置:
```ini
[Unit]
Description=FRP Client Service
After=network.target

[Service]
Type=simple
User=nobody
Restart=on-failure
RestartSec=5s
ExecStart=/opt/frp/frpc -c /opt/frp/frpc.toml
ExecReload=/bin/kill -s HUP $MAINPID

[Install]
WantedBy=multi-user.target
```

#### 启用并启动服务
```bash
sudo systemctl daemon-reload
sudo systemctl enable frpc
sudo systemctl start frpc
```

#### 检查服务状态
```bash
sudo systemctl status frpc
```

### 5. 安装Web应用依赖(示例)

如果你的Web应用是Node.js项目:

```bash
cd /path/to/web_burn
npm install
```

### 6. 配置防火墙(可选)

如果启用了防火墙,需要允许本地端口:

```bash
sudo pacman -S ufw
sudo ufw allow 8080/tcp
sudo ufw enable
```

## 开发工作流

### 启动开发服务器

```bash
cd /path/to/web_burn
npm run dev
```

### 访问测试

通过HTTPS访问:
```
https://www.gumpyang.com.cn/webserialburn
```

### 查看日志

#### FRP日志
```bash
sudo journalctl -u frpc -f
```

#### Web应用日志
根据你的应用配置查看相应日志文件

## 常见问题

### Q: 串口设备访问被拒绝
A: 确保用户在uucp组中,并已注销重新登录:
```bash
groups | grep uucp
```

### Q: FRP无法连接到服务器
A: 检查防火墙和网络连接:
```bash
ping 你的ECS公网IP
telnet 你的ECS公网IP 7000
```

### Q: 如何查看USB设备信息
A: 使用lsusb命令:
```bash
lsusb
dmesg | grep tty
```

### Q: Node.js版本不兼容
A: 使用nvm管理Node.js版本:
```bash
yay -S nvm
nvm install 18
nvm use 18
```

## Arch Linux特有优势

1. **滚动更新**: 始终获得最新软件包
2. **AUR支持**: 可安装各种社区软件包
3. **轻量级**: 最小化系统占用
4. **自定义性强**: 完全掌控系统配置

## 与Windows开发环境的区别

| 项目 | Windows | Arch Linux |
|------|---------|------------|
| 串口组 | 无需配置 | uucp组 |
| 串口设备 | COM1, COM2 | /dev/ttyUSB0, /dev/ttyACM0 |
| 服务管理 | 任务计划程序 | systemd |
| 包管理 | 手动下载 | pacman/yay |
| 权限管理 | UAC | sudo |

## 生产部署建议

从Arch Linux开发环境切换到生产环境:

1. 确保FRP配置一致
2. 使用systemd管理所有服务
3. 配置日志轮转:
   ```bash
   sudo pacman -S logrotate
   ```
4. 设置定时备份
5. 监控系统资源

## 安全建议

1. **及时更新系统**:
   ```bash
   sudo pacman -Syu
   ```

2. **使用防火墙**:
   ```bash
   sudo ufw enable
   sudo ufw default deny incoming
   sudo ufw allow 8080/tcp
   ```

3. **限制SSH访问**(如有):
   ```bash
   sudo ufw allow from 你的IP地址 to any port 22
   ```

4. **定期检查日志**:
   ```bash
   sudo journalctl -p err -b
   ```

## 性能优化

1. **禁用不必要的服务**:
   ```bash
   systemctl list-unit-files --state=enabled
   sudo systemctl disable 不需要的服务
   ```

2. **优化启动速度**:
   ```bash
   systemd-analyze blame
   ```

3. **监控资源使用**:
   ```bash
   sudo pacman -S htop
   htop
   ```

## 参考资源

- [Arch Linux Wiki](https://wiki.archlinux.org/)
- [Arch Linux串口配置](https://wiki.archlinux.org/title/Working_with_the_serial_console)
- [systemd服务管理](https://wiki.archlinux.org/title/Systemd)
- [FRP官方文档](https://github.com/fatedier/frp)

---

**最后更新**: 2025-11-12
