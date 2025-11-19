# FreqChip Web烧录工具 - WSL2部署指南

本指南帮助您在WSL2环境中部署和运行FreqChip Web烧录工具，包括数据库配置和完整的测试流程。

## 🚀 快速开始

### 前置要求

1. **WSL2环境**
   ```bash
   # 检查WSL版本
   wsl --version
   ```

2. **Docker Desktop**
   - 确保Docker Desktop已安装
   - 启用WSL2集成：Settings > Resources > WSL Integration

3. **Node.js 18+** (如果没有，脚本会自动安装)

### 一键部署

在项目根目录下运行：

```bash
# 自动部署和测试
./scripts/deploy-and-test-wsl2.sh
```

## 📋 手动部署步骤

### 1. 环境检查

```bash
# 检查WSL2环境
grep Microsoft /proc/version

# 检查Docker状态
docker info
```

### 2. 数据库部署

```bash
# 启动MySQL容器
./scripts/docker-mysql-freqchip.sh

# 验证数据库连接
docker exec freqchip-mysql-dev mysqladmin ping -h localhost
```

### 3. 应用部署

```bash
# 安装依赖
npm install
npm install mysql2 sequelize

# 安装Vue3依赖（如果使用Vue3模式）
cd main-app && npm install && cd ..

# 构建Vue3应用
cd main-app && npm run build && cd ..

# 启动应用
DATABASE_ENABLED=true node app.js
```

### 4. 功能测试

```bash
# 测试数据库连接
node test/test-database-connection.js

# 测试API接口
curl http://localhost:3000/api/status
curl http://localhost:3000/health
curl http://localhost:3000/api/database/status
```

## 🗄️ 数据库配置

### 连接信息

- **主机**: localhost
- **端口**: 3307
- **数据库**: freqchip_burn
- **用户名**: freqchip_user
- **密码**: freqchip_dev_2024

### 环境变量配置

开发环境 (`.env.development`):
```bash
DATABASE_ENABLED=true
DB_HOST=localhost
DB_PORT=3307
DB_USER=freqchip_user
DB_PASSWORD=freqchip_dev_2024
DB_NAME=freqchip_burn
```

生产环境 (`.env.production`):
```bash
DATABASE_ENABLED=true
DB_HOST=localhost
DB_PORT=3306  # 生产环境可能使用不同端口
DB_USER=freqchip_prod_user
DB_PASSWORD=CHANGE_THIS_SECURE_PASSWORD
DB_NAME=freqchip_prod
```

## 🔗 API接口

### 基础接口

- **应用状态**: `GET /api/status`
- **健康检查**: `GET /health`
- **调试信息**: `GET /api/debug` (仅开发环境)

### 数据库接口

- **数据库状态**: `GET /api/database/status`
- **数据库健康**: `GET /api/database/health`
- **数据库统计**: `GET /api/database/stats`

### 响应示例

```json
{
  "status": "ok",
  "database": {
    "connected": true,
    "config": {
      "host": "localhost",
      "port": 3307,
      "database": "freqchip_burn"
    }
  }
}
```

## 🛠️ 管理命令

### 应用管理

```bash
# 启动应用
DATABASE_ENABLED=true node app.js

# 后台运行
DATABASE_ENABLED=true nohup node app.js > logs/app.log 2>&1 &

# 查看日志
tail -f logs/app.log

# 停止应用
pkill -f "node.*app.js"
```

### 数据库管理

```bash
# 查看数据库状态
docker ps | grep freqchip-mysql-dev

# 连接数据库
docker exec -it freqchip-mysql-dev mysql -u freqchip_user -pfreqchip_dev_2024 freqchip_burn

# 查看数据库日志
docker logs -f freqchip-mysql-dev

# 重启数据库
docker restart freqchip-mysql-dev
```

## 🔧 故障排查

### 常见问题

1. **端口冲突**
   ```bash
   # 检查端口占用
   lsof -i :3000
   lsof -i :3307

   # 停止占用进程
   sudo kill -9 <PID>
   ```

2. **数据库连接失败**
   ```bash
   # 检查数据库容器状态
   docker ps

   # 检查数据库日志
   docker logs freqchip-mysql-dev

   # 重启数据库容器
   docker restart freqchip-mysql-dev
   ```

3. **依赖安装失败**
   ```bash
   # 清理npm缓存
   npm cache clean --force

   # 删除node_modules重新安装
   rm -rf node_modules package-lock.json
   npm install
   ```

4. **WSL2网络问题**
   ```bash
   # 检查WSL2网络配置
   cat /etc/resolv.conf

   # 检查Windows主机IP
   ip route | grep default
   ```

### 日志位置

- **应用日志**: `logs/app.log`
- **数据库日志**: `docker logs freqchip-mysql-dev`
- **系统日志**: `/var/log/syslog`

## 📊 性能优化

### 数据库优化

```sql
-- MySQL配置优化
SET GLOBAL innodb_buffer_pool_size = 1073741824;  -- 1GB
SET GLOBAL max_connections = 200;
SET GLOBAL query_cache_size = 134217728;  -- 128MB
```

### 应用优化

```bash
# 启用集群模式
NODE_ENV=production node app.js

# 使用PM2管理进程
npm install -g pm2
pm2 start app.js --name freqchip-web-burn
```

## 🔐 安全配置

### 生产环境安全

1. **更改默认密码**
2. **启用SSL/TLS**
3. **配置防火墙**
4. **定期备份数据**

### 数据库安全

```bash
# 创建只读用户
CREATE USER 'readonly'@'%' IDENTIFIED BY 'secure_password';
GRANT SELECT ON freqchip_burn.* TO 'readonly'@'%';

# 限制访问IP
CREATE USER 'app_user'@'192.168.1.%' IDENTIFIED BY 'secure_password';
```

## 📈 监控和日志

### 健康检查

```bash
# 应用健康检查
curl http://localhost:3000/health

# 数据库健康检查
curl http://localhost:3000/api/database/health
```

### 日志监控

```bash
# 实时查看应用日志
tail -f logs/app.log

# 监控数据库连接
docker stats freqchip-mysql-dev
```

## 🆘 获取帮助

如果遇到问题，请：

1. 检查日志文件
2. 运行健康检查
3. 查看API文档
4. 联系开发团队

---

**注意**: 本部署方案专为WSL2环境优化，确保在WSL2中运行以获得最佳体验。