@echo off
REM FreqChip Web烧录工具 - MySQL数据库启动脚本 (Windows版本)
REM 专为WSL2环境优化，支持Docker Desktop集成

setlocal enabledelayedexpansion

REM 配置变量
set CONTAINER_NAME=freqchip-mysql-dev
set DB_NAME=freqchip_burn
set DB_USER=freqchip_user
set DB_PASSWORD=freqchip_dev_2024
set DB_ROOT_PASSWORD=freqchip_root_2024
set DB_PORT=3306
set MYSQL_VERSION=8.0
set VOLUME_NAME=freqchip-mysql-data

echo 🚀 FreqChip MySQL数据库启动脚本
echo ==================================

REM 检查Docker是否运行
docker info >nul 2>&1
if errorlevel 1 (
    echo ❌ Docker未运行，请先启动Docker Desktop
    pause
    exit /b 1
)

echo ✅ Docker运行正常

REM 检查容器是否已存在
docker ps -a --format "table {{.Names}}" | findstr /R "^%CONTAINER_NAME%$" >nul
if not errorlevel 1 (
    echo ⚠️  容器 %CONTAINER_NAME% 已存在

    REM 检查容器是否在运行
    docker ps --format "table {{.Names}}" | findstr /R "^%CONTAINER_NAME%$" >nul
    if not errorlevel 1 (
        echo ✅ 容器正在运行中

        REM 显示容器信息
        echo 📋 容器信息:
        docker port %CONTAINER_NAME%

        REM 测试连接
        echo 🔍 测试数据库连接...
        docker exec %CONTAINER_NAME% mysqladmin ping -h localhost --silent >nul
        if not errorlevel 1 (
            echo ✅ 数据库连接正常
        ) else (
            echo ❌ 数据库连接失败
            pause
            exit /b 1
        )
    ) else (
        echo ⚠️  容器未运行，正在启动...
        docker start %CONTAINER_NAME%
        echo ✅ 容器启动成功
    )
) else (
    echo 🏗️  创建新的MySQL容器...

    REM 创建数据持久化卷（如果不存在）
    docker volume ls --format "{{.Name}}" | findstr /R "^%VOLUME_NAME%$" >nul
    if errorlevel 1 (
        echo 📁 创建数据卷: %VOLUME_NAME%
        docker volume create %VOLUME_NAME%
    )

    REM 启动新容器
    docker run -d ^
        --name %CONTAINER_NAME% ^
        -p %DB_PORT%:3306 ^
        -v %VOLUME_NAME%:/var/lib/mysql ^
        -v %cd%\database-init:/docker-entrypoint-initdb.d ^
        -e MYSQL_ROOT_PASSWORD=%DB_ROOT_PASSWORD% ^
        -e MYSQL_DATABASE=%DB_NAME% ^
        -e MYSQL_USER=%DB_USER% ^
        -e MYSQL_PASSWORD=%DB_PASSWORD% ^
        --restart unless-stopped ^
        mysql:%MYSQL_VERSION% ^
        --default-authentication-plugin=mysql_native_password ^
        --character-set-server=utf8mb4 ^
        --collation-server=utf8mb4_unicode_ci

    echo ✅ 容器创建成功，等待MySQL启动...

    REM 等待MySQL完全启动
    echo ⏳ 等待MySQL服务启动...
    set /a counter=0
    :wait_loop
    set /a counter+=1
    docker exec %CONTAINER_NAME% mysqladmin ping -h localhost --silent >nul 2>&1
    if not errorlevel 1 (
        echo ✅ MySQL服务已启动
        goto continue
    )

    if %counter% geq 30 (
        echo ❌ MySQL启动超时
        pause
        exit /b 1
    )

    echo | set /p dummy=.
    timeout /t 1 /nobreak >nul
    goto wait_loop
)

:continue
REM 显示连接信息
echo.
echo 📋 数据库连接信息:
echo ==================================
echo 🏷️  容器名称: %CONTAINER_NAME%
echo 🌐 主机地址: localhost
echo 🔌 端口: %DB_PORT%
echo 🗄️  数据库: %DB_NAME%
echo 👤 用户名: %DB_USER%
echo 🔑 密码: %DB_PASSWORD%
echo 📁 数据卷: %VOLUME_NAME%
echo.

REM WSL2特定说明
echo 🐧 WSL2访问说明:
echo ==================================
echo • 在WSL2中，使用 localhost:%DB_PORT% 访问
echo • 在Windows中，使用 localhost:%DB_PORT% 访问
echo • Docker Desktop已启用WSL2集成，网络互通
echo.

REM 连接字符串示例
echo 🔗 连接字符串示例:
echo ==================================
echo MySQL CLI: mysql -h localhost -P %DB_PORT% -u %DB_USER% -p%DB_PASSWORD% %DB_NAME%
echo Node.js: mysql://%DB_USER%:%DB_PASSWORD%@localhost:%DB_PORT%/%DB_NAME%
echo.

REM 管理命令
echo 🛠️  常用管理命令:
echo ==================================
echo 查看状态: docker ps ^| findstr %CONTAINER_NAME%
echo 停止容器: docker stop %CONTAINER_NAME%
echo 启动容器: docker start %CONTAINER_NAME%
echo 删除容器: docker rm -f %CONTAINER_NAME%
echo 连接数据库: docker exec -it %CONTAINER_NAME% mysql -u %DB_USER% -p%DB_PASSWORD% %DB_NAME%
echo.

echo 🎉 FreqChip MySQL数据库配置完成！
pause