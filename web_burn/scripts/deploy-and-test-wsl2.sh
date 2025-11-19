#!/bin/bash

# FreqChip Web烧录工具 - WSL2部署和测试脚本
# 完整的WSL2环境部署、数据库配置和功能测试

set -e

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 配置变量
PROJECT_DIR="$(pwd)"
WSL_USER=$(whoami)
NODE_VERSION="18"
APP_PORT="3000"

echo -e "${PURPLE}🚀 FreqChip Web烧录工具 - WSL2部署脚本${NC}"
echo "========================================"
echo -e "${BLUE}📋 部署信息:${NC}"
echo "   📁 项目目录: ${PROJECT_DIR}"
echo "   👤 WSL用户: ${WSL_USER}"
echo "   🐧 操作系统: $(uname -a)"
echo ""

# 检查WSL2环境
check_wsl_environment() {
    echo -e "${CYAN}🔍 检查WSL2环境...${NC}"

    # 检查是否为WSL环境
    if ! grep -q Microsoft /proc/version; then
        echo -e "${RED}❌ 当前环境不是WSL${NC}"
        exit 1
    fi

    echo -e "${GREEN}✅ WSL环境确认${NC}"

    # 检查Docker是否可用
    if ! command -v docker &> /dev/null; then
        echo -e "${RED}❌ Docker未安装或不可用${NC}"
        echo -e "${YELLOW}💡 请确保Docker Desktop已启用WSL2集成${NC}"
        exit 1
    fi

    # 检查Docker服务状态
    if ! docker info &> /dev/null; then
        echo -e "${RED}❌ Docker服务未运行${NC}"
        echo -e "${YELLOW}💡 请启动Docker Desktop${NC}"
        exit 1
    fi

    echo -e "${GREEN}✅ Docker服务正常${NC}"

    # 检查Node.js版本
    if command -v node &> /dev/null; then
        NODE_CURRENT=$(node --version | cut -d'v' -f2)
        echo -e "${GREEN}✅ Node.js已安装: ${NODE_CURRENT}${NC}"
    else
        echo -e "${YELLOW}⚠️  Node.js未安装，开始安装...${NC}"
        install_nodejs
    fi
}

# 安装Node.js
install_nodejs() {
    echo -e "${BLUE}📦 安装Node.js ${NODE_VERSION}...${NC}"

    # 更新包列表
    sudo apt update

    # 安装必要的依赖
    sudo apt install -y curl wget gnupg ca-certificates

    # 添加NodeSource仓库
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | sudo -E bash -

    # 安装Node.js
    sudo apt install -y nodejs

    # 验证安装
    NODE_VERSION_CHECK=$(node --version)
    echo -e "${GREEN}✅ Node.js安装成功: ${NODE_VERSION_CHECK}${NC}"
}

# 部署数据库
deploy_database() {
    echo -e "${CYAN}🗄️  部署MySQL数据库...${NC}"

    # 停止并删除现有容器
    if docker ps -a --format '{{.Names}}' | grep -q "freqchip-mysql-dev"; then
        echo -e "${YELLOW}⚠️  发现现有MySQL容器，正在删除...${NC}"
        docker rm -f freqchip-mysql-dev
    fi

    # 启动MySQL容器
    echo -e "${BLUE}🏗️  启动MySQL容器...${NC}"
    ./scripts/docker-mysql-freqchip.sh

    # 等待数据库完全就绪
    echo -e "${YELLOW}⏳ 等待数据库完全就绪...${NC}"
    sleep 10

    # 测试数据库连接
    echo -e "${BLUE}🔍 测试数据库连接...${NC}"
    if docker exec freqchip-mysql-dev mysqladmin ping -h localhost --silent; then
        echo -e "${GREEN}✅ 数据库连接正常${NC}"
    else
        echo -e "${RED}❌ 数据库连接失败${NC}"
        exit 1
    fi
}

# 安装项目依赖
install_dependencies() {
    echo -e "${CYAN}📦 安装项目依赖...${NC}"

    # 检查package.json是否存在
    if [ ! -f "package.json" ]; then
        echo -e "${RED}❌ package.json文件不存在${NC}"
        exit 1
    fi

    # 安装依赖
    echo -e "${BLUE}🔧 安装npm依赖...${NC}"
    npm install

    # 特别安装数据库相关依赖
    echo -e "${BLUE}🗄️  安装数据库依赖...${NC}"
    npm install mysql2 sequelize

    # 安装Vue3应用依赖
    if [ -d "main-app" ] && [ -f "main-app/package.json" ]; then
        echo -e "${BLUE}🎨 安装Vue3应用依赖...${NC}"
        cd main-app && npm install && cd ..
    fi

    echo -e "${GREEN}✅ 依赖安装完成${NC}"
}

# 构建Vue3应用
build_vue_app() {
    echo -e "${CYAN}🏗️  构建Vue3应用...${NC}"

    if [ ! -d "main-app" ]; then
        echo -e "${YELLOW}⚠️  main-app目录不存在，跳过Vue3构建${NC}"
        return
    fi

    cd main-app

    # 检查是否有构建脚本
    if npm run build --silent 2>/dev/null; then
        echo -e "${GREEN}✅ Vue3应用构建成功${NC}"
    else
        echo -e "${YELLOW}⚠️  Vue3应用构建失败或跳过${NC}"
    fi

    cd ..
}

# 测试数据库连接
test_database_connection() {
    echo -e "${CYAN}🔍 测试数据库连接...${NC}"

    if [ ! -f "test/test-database-connection.js" ]; then
        echo -e "${YELLOW}⚠️  数据库测试脚本不存在${NC}"
        return
    fi

    # 运行数据库连接测试
    echo -e "${BLUE}🧪 运行数据库连接测试...${NC}"
    node test/test-database-connection.js

    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ 数据库连接测试通过${NC}"
    else
        echo -e "${RED}❌ 数据库连接测试失败${NC}"
        exit 1
    fi
}

# 启动应用
start_application() {
    echo -e "${CYAN}🚀 启动FreqChip应用...${NC}"

    # 检查端口是否被占用
    if lsof -Pi :${APP_PORT} -sTCP:LISTEN -t >/dev/null 2>&1; then
        echo -e "${YELLOW}⚠️  端口${APP_PORT}已被占用，尝试停止现有进程...${NC}"
        pkill -f "node.*app.js" || true
        sleep 2
    fi

    # 启动应用
    echo -e "${BLUE}🎯 启动应用服务...${NC}"
    DATABASE_ENABLED=true nohup node app.js > logs/app.log 2>&1 &
    APP_PID=$!

    echo -e "${GREEN}✅ 应用已启动，PID: ${APP_PID}${NC}"

    # 等待应用启动
    echo -e "${YELLOW}⏳ 等待应用启动...${NC}"
    sleep 5

    # 检查应用状态
    if curl -s http://localhost:${APP_PORT}/api/status > /dev/null; then
        echo -e "${GREEN}✅ 应用启动成功${NC}"
    else
        echo -e "${RED}❌ 应用启动失败${NC}"
        echo -e "${YELLOW}📋 查看应用日志: tail -f logs/app.log${NC}"
        exit 1
    fi
}

# 运行集成测试
run_integration_tests() {
    echo -e "${CYAN}🧪 运行集成测试...${NC}"

    # 测试应用API
    echo -e "${BLUE}🔍 测试应用API...${NC}"

    # 状态检查
    STATUS_RESPONSE=$(curl -s http://localhost:${APP_PORT}/api/status)
    if echo "$STATUS_RESPONSE" | grep -q '"status":"ok"'; then
        echo -e "${GREEN}✅ API状态检查通过${NC}"
    else
        echo -e "${RED}❌ API状态检查失败${NC}"
        return 1
    fi

    # 健康检查
    HEALTH_RESPONSE=$(curl -s http://localhost:${APP_PORT}/health)
    if echo "$HEALTH_RESPONSE" | grep -q '"status":"healthy"'; then
        echo -e "${GREEN}✅ 健康检查通过${NC}"
    else
        echo -e "${YELLOW}⚠️  健康检查状态非健康，可能包含警告信息${NC}"
    fi

    # 数据库状态检查
    if [ "$DATABASE_ENABLED" = "true" ]; then
        DB_STATUS_RESPONSE=$(curl -s http://localhost:${APP_PORT}/api/database/status)
        if echo "$DB_STATUS_RESPONSE" | grep -q '"status":"ok"'; then
            echo -e "${GREEN}✅ 数据库状态检查通过${NC}"
        else
            echo -e "${RED}❌ 数据库状态检查失败${NC}"
            return 1
        fi

        # 数据库健康检查
        DB_HEALTH_RESPONSE=$(curl -s http://localhost:${APP_PORT}/api/database/health)
        if echo "$DB_HEALTH_RESPONSE" | grep -q '"status":"healthy"'; then
            echo -e "${GREEN}✅ 数据库健康检查通过${NC}"
        else
            echo -e "${YELLOW}⚠️  数据库健康检查状态需要关注${NC}"
        fi
    fi

    echo -e "${GREEN}✅ 集成测试完成${NC}"
}

# 显示部署信息
show_deployment_info() {
    echo ""
    echo -e "${PURPLE}🎉 WSL2部署完成！${NC}"
    echo "========================================"
    echo -e "${BLUE}📋 服务信息:${NC}"
    echo "   🌐 应用地址: http://localhost:${APP_PORT}"
    echo "   🗄️  数据库: localhost:3307"
    echo "   👤 数据库用户: freqchip_user"
    echo "   🔐 数据库密码: freqchip_dev_2024"
    echo "   🗄️  数据库名称: freqchip_burn"
    echo ""
    echo -e "${BLUE}🔗 有用的链接:${NC}"
    echo "   📊 API状态: http://localhost:${APP_PORT}/api/status"
    echo "   ❤️  健康检查: http://localhost:${APP_PORT}/health"
    echo "   🗄️  数据库状态: http://localhost:${APP_PORT}/api/database/status"
    echo "   🐛 调试信息: http://localhost:${APP_PORT}/api/debug"
    echo ""
    echo -e "${BLUE}🛠️  管理命令:${NC}"
    echo "   📋 查看应用日志: tail -f logs/app.log"
    echo "   🗄️  数据库连接: docker exec -it freqchip-mysql-dev mysql -u freqchip_user -pfreqchip_dev_2024 freqchip_burn"
    echo "   🛑 停止应用: pkill -f 'node.*app.js'"
    echo "   🔄 重启应用: DATABASE_ENABLED=true node app.js"
    echo ""
    echo -e "${GREEN}✨ 部署成功！现在可以在WSL2中访问FreqChip Web烧录工具了！${NC}"
}

# 主函数
main() {
    # 创建日志目录
    mkdir -p logs

    # 执行部署步骤
    check_wsl_environment
    deploy_database
    install_dependencies
    build_vue_app
    test_database_connection
    start_application
    run_integration_tests
    show_deployment_info
}

# 错误处理
trap 'echo -e "${RED}❌ 部署过程中发生错误，请检查日志${NC}"; exit 1' ERR

# 运行主函数
main "$@"