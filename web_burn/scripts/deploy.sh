#!/bin/bash

# =============================================================================
# FreqChip Web烧录工具 - 自动化部署脚本
# 版本: v1.0.0
# 更新日期: 2025-11-18
# 用途: 完整自动化部署，包括环境检查、应用部署、网络配置和验证测试
# 使用方法: sudo ./scripts/deploy.sh [选项]
# 选项:
#   --env ENVIRONMENT     部署环境 (development|production) [默认: production]
#   --skip-ssl          跳过SSL证书配置
#   --skip-frp          跳过FRP配置
#   --backup-only       仅执行备份
#   --rollback VERSION  回滚到指定版本
#   --help              显示帮助信息
# =============================================================================

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() {
    echo -e "${BLUE}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

# 全局变量
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="/opt/backups/freqchip-web-burn"
LOG_FILE="/var/log/freqchip-deploy.log"
ENVIRONMENT="production"
SKIP_SSL=false
SKIP_FRP=false
BACKUP_ONLY=false
ROLLBACK_VERSION=""

# 配置文件
ENV_FILE=".env.production"
APP_DIR="/opt/freqchip-web-burn"
NGINX_CONFIG="/etc/nginx/sites-available/freqchip-web-burn"
FRP_CLIENT_CONFIG="/etc/frp/frpc.toml"

# 帮助信息
show_help() {
    cat << EOF
FreqChip Web烧录工具 - 自动化部署脚本

用法: $0 [选项]

选项:
    --env ENVIRONMENT     部署环境 (development|production) [默认: production]
    --skip-ssl          跳过SSL证书配置
    --skip-frp          跳过FRP配置
    --backup-only       仅执行备份
    --rollback VERSION  回滚到指定版本
    --help              显示帮助信息

示例:
    $0                          # 生产环境完整部署
    $0 --env development        # 开发环境部署
    $0 --skip-ssl --skip-frp    # 跳过SSL和FRP配置
    $0 --backup-only            # 仅执行备份
    $0 --rollback 20251118_120000 # 回滚到指定版本

注意: 此脚本需要root权限执行
EOF
}

# 参数解析
parse_arguments() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --env)
                ENVIRONMENT="$2"
                shift 2
                ;;
            --skip-ssl)
                SKIP_SSL=true
                shift
                ;;
            --skip-frp)
                SKIP_FRP=true
                shift
                ;;
            --backup-only)
                BACKUP_ONLY=true
                shift
                ;;
            --rollback)
                ROLLBACK_VERSION="$2"
                shift 2
                ;;
            --help)
                show_help
                exit 0
                ;;
            *)
                log_error "未知参数: $1"
                show_help
                exit 1
                ;;
        esac
    done

    # 验证环境参数
    if [[ ! "$ENVIRONMENT" =~ ^(development|production)$ ]]; then
        log_error "无效的环境参数: $ENVIRONMENT"
        exit 1
    fi

    # 设置环境文件
    if [[ "$ENVIRONMENT" == "development" ]]; then
        ENV_FILE=".env.development"
    fi
}

# 检查root权限
check_root_privileges() {
    if [[ $EUID -ne 0 ]]; then
        log_error "此脚本需要root权限执行"
        log_info "请使用: sudo $0 $*"
        exit 1
    fi
}

# 初始化日志
initialize_logging() {
    mkdir -p "$(dirname "$LOG_FILE")"
    mkdir -p "$BACKUP_DIR"

    # 创建日志文件
    if [[ ! -f "$LOG_FILE" ]]; then
        touch "$LOG_FILE"
        chmod 644 "$LOG_FILE"
    fi

    log_info "========= 开始部署 ========="
    log_info "脚本版本: v1.0.0"
    log_info "部署环境: $ENVIRONMENT"
    log_info "项目目录: $PROJECT_DIR"
    log_info "备份目录: $BACKUP_DIR"
    log_info "参数配置: SSL=${SKIP_SSL}, FRP=${SKIP_FRP}"
}

# 系统环境检查
check_system_environment() {
    log_info "检查系统环境..."

    # 检查操作系统
    if [[ -f /etc/os-release ]]; then
        . /etc/os-release
        log_info "操作系统: $PRETTY_NAME"
    else
        log_warning "无法检测操作系统版本"
    fi

    # 检查系统资源
    local total_mem=$(free -m | awk 'NR==2{print $2}')
    local available_mem=$(free -m | awk 'NR==2{print $7}')
    local disk_usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')

    log_info "内存总量: ${total_mem}MB, 可用: ${available_mem}MB"
    log_info "磁盘使用率: ${disk_usage}%"

    # 资源检查
    if [[ $total_mem -lt 4096 ]]; then
        log_warning "系统内存不足4GB，可能影响性能"
    fi

    if [[ $disk_usage -gt 80 ]]; then
        log_warning "磁盘使用率超过80%，建议清理空间"
    fi

    # 检查网络连通性
    if ping -c 4 8.8.8.8 >/dev/null 2>&1; then
        log_success "网络连通性正常"
    else
        log_error "网络连通性异常"
        exit 1
    fi
}

# 检查软件依赖
check_software_dependencies() {
    log_info "检查软件依赖..."

    # 检查Node.js
    if command -v node >/dev/null 2>&1; then
        local node_version=$(node --version)
        log_info "Node.js版本: $node_version"

        # 验证Node.js版本
        local node_major=$(echo "$node_version" | cut -d'.' -f1 | sed 's/v//')
        if [[ $node_major -lt 18 ]]; then
            log_error "Node.js版本过低，需要18.x或更高版本"
            exit 1
        fi
    else
        log_error "Node.js未安装，请先安装Node.js 18.x或更高版本"
        exit 1
    fi

    # 检查npm
    if command -v npm >/dev/null 2>&1; then
        local npm_version=$(npm --version)
        log_info "npm版本: $npm_version"
    else
        log_error "npm未安装"
        exit 1
    fi

    # 检查其他依赖
    local dependencies=("git" "curl" "wget")
    for dep in "${dependencies[@]}"; do
        if command -v "$dep" >/dev/null 2>&1; then
            log_info "✓ $dep 已安装"
        else
            log_error "✗ $dep 未安装"
            exit 1
        fi
    done
}

# 检查端口可用性
check_port_availability() {
    log_info "检查端口可用性..."

    local ports=(3000 80 443 22)
    for port in "${ports[@]}"; do
        if netstat -tlnp 2>/dev/null | grep -q ":$port "; then
            local pid=$(netstat -tlnp 2>/dev/null | grep ":$port " | awk '{print $7}' | cut -d'/' -f1)
            log_warning "端口 $port 已被进程 $pid 占用"

            if [[ $port -eq 3000 ]]; then
                log_info "尝试终止占用3000端口的进程..."
                kill -9 "$pid" 2>/dev/null || true
                sleep 2
            fi
        else
            log_info "✓ 端口 $port 可用"
        fi
    done
}

# 创建备份
create_backup() {
    log_info "创建部署前备份..."

    local backup_name="$(date +%Y%m%d_%H%M%S)"
    local backup_path="$BACKUP_DIR/deploy_backup_$backup_name"

    mkdir -p "$backup_path"

    # 备份应用代码（如果存在）
    if [[ -d "$APP_DIR" ]]; then
        log_info "备份应用代码..."
        tar -czf "$backup_path/app_code.tar.gz" -C "$(dirname "$APP_DIR")" "$(basename "$APP_DIR")"
    fi

    # 备份配置文件
    log_info "备份配置文件..."
    {
        [[ -f "$APP_DIR/$ENV_FILE" ]] && cp "$APP_DIR/$ENV_FILE" "$backup_path/"
        [[ -f "$APP_DIR/ecosystem.config.js" ]] && cp "$APP_DIR/ecosystem.config.js" "$backup_path/"
        [[ -f "$NGINX_CONFIG" ]] && cp "$NGINX_CONFIG" "$backup_path/"
        [[ -f "$FRP_CLIENT_CONFIG" ]] && cp "$FRP_CLIENT_CONFIG" "$backup_path/"
        [[ -f "/etc/systemd/system/freqchip-web-burn.service" ]] && cp "/etc/systemd/system/freqchip-web-burn.service" "$backup_path/"
    } 2>/dev/null || true

    # 备份当前运行的进程信息
    if command -v pm2 >/dev/null 2>&1; then
        pm2 status > "$backup_path/pm2_status.txt" 2>/dev/null || true
        pm2 save 2>/dev/null || true
    fi

    log_success "备份完成: $backup_path"
    echo "$backup_name" > "$BACKUP_DIR/.last_backup"
}

# 部署应用代码
deploy_application_code() {
    log_info "部署应用代码..."

    # 创建应用目录
    mkdir -p "$APP_DIR"

    # 复制项目文件
    log_info "复制项目文件..."
    rsync -av --exclude='.git' --exclude='node_modules' --exclude='logs' --exclude='.DS_Store' \
          "$PROJECT_DIR/" "$APP_DIR/"

    # 设置权限
    chown -R freqchip:freqchip "$APP_DIR" 2>/dev/null || chown -R "$(whoami)" "$APP_DIR"
    chmod -R 755 "$APP_DIR"

    cd "$APP_DIR"

    # 安装依赖
    log_info "安装应用依赖..."
    npm ci --production

    # 安装Vue3应用依赖
    if [[ -d "main-app" ]]; then
        log_info "安装Vue3应用依赖..."
        cd main-app
        npm ci --production
        cd ..
    fi

    # 配置环境文件
    if [[ ! -f "$ENV_FILE" ]]; then
        log_info "创建环境配置文件..."
        cp .env.example "$ENV_FILE"

        # 更新环境配置
        sed -i "s/development/$ENVIRONMENT/g" "$ENV_FILE"

        if [[ "$ENVIRONMENT" == "production" ]]; then
            # 生产环境特定配置
            echo "NODE_ENV=production" >> "$ENV_FILE"
            echo "LOG_FILE_ENABLED=true" >> "$ENV_FILE"
            echo "LOG_LEVEL=info" >> "$ENV_FILE"
        fi
    fi

    # 设置敏感文件权限
    chmod 600 "$ENV_FILE"

    log_success "应用代码部署完成"
}

# 配置PM2
configure_pm2() {
    log_info "配置PM2进程管理..."

    cd "$APP_DIR"

    # 安装PM2（如果未安装）
    if ! command -v pm2 >/dev/null 2>&1; then
        log_info "安装PM2..."
        npm install -g pm2
    fi

    # 创建PM2配置文件
    cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'freqchip-web-burn',
    script: 'app.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: '$ENVIRONMENT',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max-old-space-size=1024',
    watch: false,
    ignore_watch: ['node_modules', 'logs'],
    restart_delay: 4000
  }]
};
EOF

    # 创建日志目录
    mkdir -p logs
    chmod 755 logs

    # 配置PM2启动脚本
    pm2 startup 2>/dev/null || true
    pm2 save 2>/dev/null || true

    log_success "PM2配置完成"
}

# 配置Nginx
configure_nginx() {
    if [[ "$ENVIRONMENT" != "production" ]]; then
        log_info "开发环境跳过Nginx配置"
        return 0
    fi

    log_info "配置Nginx反向代理..."

    # 确保Nginx已安装
    if ! command -v nginx >/dev/null 2>&1; then
        log_info "安装Nginx..."
        apt-get update && apt-get install -y nginx || yum install -y nginx || pacman -S nginx
    fi

    # 创建Nginx配置
    mkdir -p "$(dirname "$NGINX_CONFIG")"

    cat > "$NGINX_CONFIG" << 'EOF'
# FreqChip Web烧录工具 - Nginx配置
upstream freqchip_backend {
    server 127.0.0.1:3000;
    keepalive 32;
}

# HTTP服务器配置
server {
    listen 80;
    server_name localhost;

    # 健康检查端点
    location /health {
        proxy_pass http://freqchip_backend;
        access_log off;
    }

    # 主应用代理
    location / {
        proxy_pass http://freqchip_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
        proxy_pass http://freqchip_backend;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

    # 启用站点
    mkdir -p /etc/nginx/sites-enabled/
    ln -sf "$NGINX_CONFIG" /etc/nginx/sites-enabled/freqchip-web-burn

    # 测试Nginx配置
    if nginx -t; then
        log_success "Nginx配置验证通过"
        systemctl reload nginx 2>/dev/null || systemctl restart nginx
    else
        log_error "Nginx配置验证失败"
        exit 1
    fi
}

# 配置SSL证书
configure_ssl() {
    if [[ "$SKIP_SSL" == true || "$ENVIRONMENT" != "production" ]]; then
        log_info "跳过SSL证书配置"
        return 0
    fi

    log_info "配置SSL证书..."

    # 检查域名配置
    if ! grep -q "server_name.*[^localhost]" "$NGINX_CONFIG"; then
        log_warning "未配置域名，跳过SSL证书申请"
        return 0
    fi

    # 安装Certbot
    if ! command -v certbot >/dev/null 2>&1; then
        log_info "安装Certbot..."
        apt-get update && apt-get install -y certbot python3-certbot-nginx || \
        yum install -y certbot python3-certbot-nginx
    fi

    # 获取域名
    local domain=$(grep "server_name" "$NGINX_CONFIG" | head -1 | awk '{print $2}' | cut -d';' -f1)

    if [[ "$domain" != "localhost" ]]; then
        log_info "为域名 $domain 申请SSL证书..."

        # 申请证书
        if certbot --nginx -d "$domain" --non-interactive --agree-tos --email "admin@$domain" --redirect; then
            log_success "SSL证书申请成功"

            # 设置自动续期
            (crontab -l 2>/dev/null; echo "0 12 * * * /usr/bin/certbot renew --quiet") | crontab -

        else
            log_warning "SSL证书申请失败，将继续使用HTTP"
        fi
    fi
}

# 配置FRP
configure_frp() {
    if [[ "$SKIP_FRP" == true || "$ENVIRONMENT" != "production" ]]; then
        log_info "跳过FRP配置"
        return 0
    fi

    log_info "配置FRP内网穿透..."

    # 创建FRP配置目录
    mkdir -p /etc/frp

    # 下载FRP（如果不存在）
    if ! command -v frpc >/dev/null 2>&1; then
        log_info "下载FRP客户端..."
        local frp_version="0.52.3"
        wget -q "https://github.com/fatedier/frp/releases/download/v${frp_version}/frp_${frp_version}_linux_amd64.tar.gz"
        tar -xzf "frp_${frp_version}_linux_amd64.tar.gz"
        cp "frp_${frp_version}_linux_amd64/frpc" /usr/local/bin/
        chmod +x /usr/local/bin/frpc
        rm -rf "frp_${frp_version}_linux_amd64" "frp_${frp_version}_linux_amd64.tar.gz"
    fi

    # 创建FRP客户端配置模板
    cat > "$FRP_CLIENT_CONFIG" << 'EOF'
# FreqChip FRP客户端配置
user = "freqchip_client"

serverAddr = "YOUR_ECS_SERVER_IP"
serverPort = 7000

auth.method = "token"
auth.token = "YOUR_SECURE_TOKEN_HERE"

[[proxies]]
name = "web_burn_http"
type = "http"
localIP = "127.0.0.1"
localPort = 3000
customDomains = ["www.yourdomain.com"]
subdomain = "webserialburn"
EOF

    log_warning "请手动编辑 $FRP_CLIENT_CONFIG 文件，填入正确的服务器地址和令牌"

    # 创建FRP服务
    cat > /etc/systemd/system/frpc.service << 'EOF'
[Unit]
Description=FRP Client
After=network.target

[Service]
Type=simple
User=nobody
ExecStart=/usr/local/bin/frpc -c /etc/frp/frpc.toml
Restart=on-failure
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF

    systemctl enable frpc 2>/dev/null || true

    log_success "FRP配置完成（需要手动配置连接参数）"
}

# 启动应用服务
start_application_services() {
    log_info "启动应用服务..."

    cd "$APP_DIR"

    # 停止现有服务
    pm2 delete freqchip-web-burn 2>/dev/null || true

    # 启动新服务
    pm2 start ecosystem.config.js

    # 等待服务启动
    log_info "等待服务启动..."
    sleep 5

    # 验证服务状态
    if pm2 status | grep -q "freqchip-web-burn.*online"; then
        log_success "应用服务启动成功"
    else
        log_error "应用服务启动失败"
        pm2 logs freqchip-web-burn --lines 20
        exit 1
    fi

    # 保存PM2配置
    pm2 save

    log_success "所有服务启动完成"
}

# 验证部署
verify_deployment() {
    log_info "验证部署结果..."

    local verification_passed=true

    # 检查应用健康状态
    log_info "检查应用健康状态..."
    if curl -f http://localhost:3000/health >/dev/null 2>&1; then
        log_success "✓ 应用健康检查通过"
    else
        log_error "✗ 应用健康检查失败"
        verification_passed=false
    fi

    # 检查API状态
    log_info "检查API状态..."
    if curl -f http://localhost:3000/api/status >/dev/null 2>&1; then
        log_success "✓ API状态检查通过"
    else
        log_error "✗ API状态检查失败"
        verification_passed=false
    fi

    # 检查端口监听
    log_info "检查端口监听状态..."
    if netstat -tlnp | grep -q ":3000 "; then
        log_success "✓ 应用端口监听正常"
    else
        log_error "✗ 应用端口未监听"
        verification_passed=false
    fi

    # 检查Nginx状态（生产环境）
    if [[ "$ENVIRONMENT" == "production" ]]; then
        log_info "检查Nginx状态..."
        if systemctl is-active nginx >/dev/null 2>&1; then
            log_success "✓ Nginx服务运行正常"
        else
            log_error "✗ Nginx服务异常"
            verification_passed=false
        fi
    fi

    # 性能基准测试
    log_info "执行性能基准测试..."
    if command -v curl >/dev/null 2>&1; then
        local response_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:3000/health)
        if (( $(echo "$response_time < 1.0" | bc -l) )); then
            log_success "✓ 响应时间正常: ${response_time}s"
        else
            log_warning "⚠ 响应时间较慢: ${response_time}s"
        fi
    fi

    # 最终验证结果
    if [[ "$verification_passed" == true ]]; then
        log_success "🎉 部署验证通过！"

        # 显示访问信息
        echo
        echo "================== 部署成功 =================="
        echo "应用访问地址:"
        echo "  本地访问: http://localhost:3000"
        if [[ "$ENVIRONMENT" == "production" ]]; then
            echo "  公网访问: https://your-domain.com"
            echo "  健康检查: https://your-domain.com/health"
        fi
        echo
        echo "服务管理命令:"
        echo "  查看状态: pm2 status"
        echo "  查看日志: pm2 logs freqchip-web-burn"
        echo "  重启服务: pm2 restart freqchip-web-burn"
        echo "  停止服务: pm2 stop freqchip-web-burn"
        echo "============================================"

    else
        log_error "❌ 部署验证失败！"

        # 提供故障排查信息
        echo
        echo "故障排查信息:"
        echo "1. 查看应用日志: pm2 logs freqchip-web-burn --lines 50"
        echo "2. 检查服务状态: pm2 status"
        echo "3. 检查端口占用: netstat -tlnp | grep :3000"
        echo "4. 查看系统日志: journalctl -u nginx -f"

        exit 1
    fi
}

# 回滚功能
rollback_to_version() {
    local version="$1"
    log_info "回滚到版本: $version"

    local backup_path="$BACKUP_DIR/deploy_backup_$version"

    if [[ ! -d "$backup_path" ]]; then
        log_error "备份版本不存在: $version"
        exit 1
    fi

    # 停止当前服务
    log_info "停止当前服务..."
    pm2 stop freqchip-web-burn 2>/dev/null || true

    # 恢复应用代码
    if [[ -f "$backup_path/app_code.tar.gz" ]]; then
        log_info "恢复应用代码..."
        rm -rf "$APP_DIR"
        tar -xzf "$backup_path/app_code.tar.gz" -C "$(dirname "$APP_DIR")"
    fi

    # 恢复配置文件
    log_info "恢复配置文件..."
    {
        [[ -f "$backup_path/$ENV_FILE" ]] && cp "$backup_path/$ENV_FILE" "$APP_DIR/"
        [[ -f "$backup_path/ecosystem.config.js" ]] && cp "$backup_path/ecosystem.config.js" "$APP_DIR/"
        [[ -f "$backup_path/freqchip-web-burn" ]] && cp "$backup_path/freqchip-web-burn" "$NGINX_CONFIG"
        [[ -f "$backup_path/frpc.toml" ]] && cp "$backup_path/frpc.toml" "$FRP_CLIENT_CONFIG"
    } 2>/dev/null || true

    # 重新安装依赖
    cd "$APP_DIR"
    npm ci --production
    if [[ -d "main-app" ]]; then
        cd main-app
        npm ci --production
        cd ..
    fi

    # 启动服务
    pm2 start ecosystem.config.js

    log_success "回滚完成"
    verify_deployment
}

# 清理函数
cleanup() {
    if [[ $? -ne 0 ]]; then
        log_error "部署过程中发生错误"
        log_info "查看详细日志: $LOG_FILE"

        # 尝试清理
        log_info "执行清理操作..."
        pm2 delete freqchip-web-burn 2>/dev/null || true
    fi
}

# 主函数
main() {
    # 设置清理陷阱
    trap cleanup EXIT

    # 解析参数
    parse_arguments "$@"

    # 检查权限
    check_root_privileges

    # 初始化日志
    initialize_logging

    # 回滚操作
    if [[ -n "$ROLLBACK_VERSION" ]]; then
        rollback_to_version "$ROLLBACK_VERSION"
        exit 0
    fi

    # 仅备份操作
    if [[ "$BACKUP_ONLY" == true ]]; then
        create_backup
        log_success "备份完成"
        exit 0
    fi

    # 部署流程
    log_info "开始 FreqChip Web烧录工具 部署流程..."

    # 环境检查
    check_system_environment
    check_software_dependencies
    check_port_availability

    # 创建备份
    create_backup

    # 部署应用
    deploy_application_code
    configure_pm2

    # 网络配置（生产环境）
    if [[ "$ENVIRONMENT" == "production" ]]; then
        configure_nginx
        configure_ssl
        configure_frp
    fi

    # 启动服务
    start_application_services

    # 验证部署
    verify_deployment

    log_success "🎉 部署完成！"
}

# 执行主函数
main "$@"