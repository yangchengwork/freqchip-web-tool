#!/bin/bash

# FreqChip Web烧录工具 - MySQL数据库启动脚本
# 专为WSL2环境优化，支持Docker Desktop集成

set -e

# 配置变量
CONTAINER_NAME="freqchip-mysql-dev"
DB_NAME="freqchip_burn"
DB_USER="freqchip_user"
DB_PASSWORD="freqchip_dev_2024"
DB_ROOT_PASSWORD="freqchip_root_2024"
DB_PORT="3307"
MYSQL_VERSION="8.0"

# 数据持久化卷名
VOLUME_NAME="freqchip-mysql-data"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 FreqChip MySQL数据库启动脚本${NC}"
echo "=================================="

# 检查Docker是否运行
if ! docker info >/dev/null 2>&1; then
    echo -e "${RED}❌ Docker未运行，请先启动Docker Desktop${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Docker运行正常${NC}"

# 检查容器是否已存在
if docker ps -a --format 'table {{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
    echo -e "${YELLOW}⚠️  容器 ${CONTAINER_NAME} 已存在${NC}"

    # 检查容器是否在运行
    if docker ps --format 'table {{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
        echo -e "${GREEN}✅ 容器正在运行中${NC}"

        # 显示容器信息
        echo -e "${BLUE}📋 容器信息:${NC}"
        docker port ${CONTAINER_NAME}

        # 测试连接
        echo -e "${BLUE}🔍 测试数据库连接...${NC}"
        if docker exec ${CONTAINER_NAME} mysqladmin ping -h localhost --silent; then
            echo -e "${GREEN}✅ 数据库连接正常${NC}"
        else
            echo -e "${RED}❌ 数据库连接失败${NC}"
            exit 1
        fi
    else
        echo -e "${YELLOW}⚠️  容器未运行，正在启动...${NC}"
        docker start ${CONTAINER_NAME}
        echo -e "${GREEN}✅ 容器启动成功${NC}"
    fi
else
    echo -e "${BLUE}🏗️  创建新的MySQL容器...${NC}"

    # 创建数据持久化卷（如果不存在）
    if ! docker volume ls --format '{{.Name}}' | grep -q "^${VOLUME_NAME}$"; then
        echo -e "${BLUE}📁 创建数据卷: ${VOLUME_NAME}${NC}"
        docker volume create ${VOLUME_NAME}
    fi

    # 启动新容器
    docker run -d \
        --name ${CONTAINER_NAME} \
        -p ${DB_PORT}:3306 \
        -v ${VOLUME_NAME}:/var/lib/mysql \
        -v $(pwd)/database-init:/docker-entrypoint-initdb.d \
        -e MYSQL_ROOT_PASSWORD=${DB_ROOT_PASSWORD} \
        -e MYSQL_DATABASE=${DB_NAME} \
        -e MYSQL_USER=${DB_USER} \
        -e MYSQL_PASSWORD=${DB_PASSWORD} \
        --restart unless-stopped \
        mysql:${MYSQL_VERSION} \
        --default-authentication-plugin=mysql_native_password \
        --character-set-server=utf8mb4 \
        --collation-server=utf8mb4_unicode_ci

    echo -e "${GREEN}✅ 容器创建成功，等待MySQL启动...${NC}"

    # 等待MySQL完全启动
    echo -e "${YELLOW}⏳ 等待MySQL服务启动...${NC}"
    for i in {1..30}; do
        if docker exec ${CONTAINER_NAME} mysqladmin ping -h localhost --silent 2>/dev/null; then
            echo -e "${GREEN}✅ MySQL服务已启动${NC}"
            break
        fi
        echo -n "."
        sleep 1
    done
    echo ""
fi

# 显示连接信息
echo ""
echo -e "${BLUE}📋 数据库连接信息:${NC}"
echo "=================================="
echo "🏷️  容器名称: ${CONTAINER_NAME}"
echo "🌐 主机地址: localhost (WSL2) / $(ip route | grep default | awk '{print $3}') (Windows主机)"
echo "🔌 端口: ${DB_PORT}"
echo "🗄️  数据库: ${DB_NAME}"
echo "👤 用户名: ${DB_USER}"
echo "🔑 密码: ${DB_PASSWORD}"
echo "📁 数据卷: ${VOLUME_NAME}"
echo ""

# WSL2特定说明
echo -e "${BLUE}🐧 WSL2访问说明:${NC}"
echo "=================================="
echo "• 在WSL2中，使用 localhost:${DB_PORT} 访问"
echo "• 在Windows中，使用 localhost:${DB_PORT} 访问"
echo "• Docker Desktop已启用WSL2集成，网络互通"
echo ""

# 连接字符串示例
echo -e "${BLUE}🔗 连接字符串示例:${NC}"
echo "=================================="
echo "MySQL CLI: mysql -h localhost -P ${DB_PORT} -u ${DB_USER} -p${DB_PASSWORD} ${DB_NAME}"
echo "Node.js: mysql://${DB_USER}:${DB_PASSWORD}@localhost:${DB_PORT}/${DB_NAME}"
echo ""

# 管理命令
echo -e "${BLUE}🛠️  常用管理命令:${NC}"
echo "=================================="
echo "查看状态: docker ps | grep ${CONTAINER_NAME}"
echo "停止容器: docker stop ${CONTAINER_NAME}"
echo "启动容器: docker start ${CONTAINER_NAME}"
echo "删除容器: docker rm -f ${CONTAINER_NAME}"
echo "连接数据库: docker exec -it ${CONTAINER_NAME} mysql -u ${DB_USER} -p${DB_PASSWORD} ${DB_NAME}"
echo ""

echo -e "${GREEN}🎉 FreqChip MySQL数据库配置完成！${NC}"