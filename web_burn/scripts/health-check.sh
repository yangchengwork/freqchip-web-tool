#!/bin/bash

# =============================================================================
# FreqChip Web烧录工具 - 健康检查脚本
# 版本: v1.0.0
# 更新日期: 2025-11-18
# 用途: 全面健康检查，包括服务状态、性能指标、安全检查和资源监控
# 使用方法: ./scripts/health-check.sh [选项]
# 选项:
#   --quick              快速检查（基础功能验证）
#   --full               完整检查（包含性能和深度检查）
#   --continuous         持续监控模式
#   --interval SECONDS   监控间隔时间 [默认: 60]
#   --output FORMAT      输出格式 (text|json|xml) [默认: text]
#   --webhook URL        检查结果发送到webhook
#   --threshold FILE     使用自定义阈值配置文件
#   --help               显示帮助信息
# =============================================================================

set -euo pipefail

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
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

log_debug() {
    if [[ "${DEBUG:-false}" == "true" ]]; then
        echo -e "${PURPLE}[DEBUG]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
    fi
}

# 全局变量
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
APP_DIR="/opt/freqchip-web-burn"
LOG_FILE="/var/log/freqchip-health-check.log"
REPORT_FILE="/var/log/freqchip-health-report.json"

# 检查配置
CHECK_MODE="full"
CONTINUOUS_MODE=false
INTERVAL=60
OUTPUT_FORMAT="text"
WEBHOOK_URL=""
THRESHOLD_FILE=""

# 默认阈值
CPU_THRESHOLD=80
MEMORY_THRESHOLD=80
DISK_THRESHOLD=80
RESPONSE_TIME_THRESHOLD=2.0
CONNECTION_THRESHOLD=100

# 检查结果统计
TOTAL_CHECKS=0
PASSED_CHECKS=0
FAILED_CHECKS=0
WARNING_CHECKS=0

# 帮助信息
show_help() {
    cat << EOF
FreqChip Web烧录工具 - 健康检查脚本

用法: $0 [选项]

选项:
    --quick              快速检查（基础功能验证）
    --full               完整检查（包含性能和深度检查）[默认]
    --continuous         持续监控模式
    --interval SECONDS   监控间隔时间 [默认: 60]
    --output FORMAT      输出格式 (text|json|xml) [默认: text]
    --webhook URL        检查结果发送到webhook
    --threshold FILE     使用自定义阈值配置文件
    --help               显示帮助信息

检查项目:
    ✓ 应用服务状态
    ✓ 网络连接性
    ✓ 系统资源使用
    ✓ 磁盘空间检查
    ✓ 内存使用检查
    ✓ 进程状态检查
    ✓ 日志错误检查
    ✓ SSL证书状态
    ✓ 性能基准测试
    ✓ 安全配置检查

示例:
    $0                           # 完整健康检查
    $0 --quick                   # 快速检查
    $0 --continuous --interval 30 # 持续监控，30秒间隔
    $0 --output json             # JSON格式输出
    $0 --webhook https://...     # 发送结果到webhook

注意: 建议使用root权限执行以获取完整的系统信息
EOF
}

# 解析命令行参数
parse_arguments() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            --quick)
                CHECK_MODE="quick"
                shift
                ;;
            --full)
                CHECK_MODE="full"
                shift
                ;;
            --continuous)
                CONTINUOUS_MODE=true
                shift
                ;;
            --interval)
                INTERVAL="$2"
                shift 2
                ;;
            --output)
                OUTPUT_FORMAT="$2"
                shift 2
                ;;
            --webhook)
                WEBHOOK_URL="$2"
                shift 2
                ;;
            --threshold)
                THRESHOLD_FILE="$2"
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

    # 验证参数
    if [[ ! "$OUTPUT_FORMAT" =~ ^(text|json|xml)$ ]]; then
        log_error "无效的输出格式: $OUTPUT_FORMAT"
        exit 1
    fi

    if [[ ! "$INTERVAL" =~ ^[0-9]+$ ]] || [[ $INTERVAL -lt 10 ]]; then
        log_error "无效的监控间隔: $INTERVAL (必须 >= 10秒)"
        exit 1
    fi
}

# 加载自定义阈值配置
load_threshold_config() {
    if [[ -n "$THRESHOLD_FILE" && -f "$THRESHOLD_FILE" ]]; then
        log_info "加载自定义阈值配置: $THRESHOLD_FILE"
        source "$THRESHOLD_FILE"
    fi
}

# 初始化日志
initialize_logging() {
    mkdir -p "$(dirname "$LOG_FILE")"
    mkdir -p "$(dirname "$REPORT_FILE")"

    # 创建日志文件
    if [[ ! -f "$LOG_FILE" ]]; then
        touch "$LOG_FILE"
        chmod 644 "$LOG_FILE"
    fi

    log_info "========= 健康检查开始 ========="
    log_info "检查模式: $CHECK_MODE"
    log_info "输出格式: $OUTPUT_FORMAT"
    log_info "持续监控: $CONTINUOUS_MODE"
    if [[ "$CONTINUOUS_MODE" == true ]]; then
        log_info "监控间隔: ${INTERVAL}秒"
    fi
}

# 更新检查统计
update_stats() {
    local status="$1"
    ((TOTAL_CHECKS++))

    case "$status" in
        "PASS")
            ((PASSED_CHECKS++))
            ;;
        "FAIL")
            ((FAILED_CHECKS++))
            ;;
        "WARN")
            ((WARNING_CHECKS++))
            ;;
    esac
}

# 格式化输出
format_output() {
    local check_name="$1"
    local status="$2"
    local message="$3"
    local details="${4:-}"

    case "$OUTPUT_FORMAT" in
        "json")
            # JSON格式输出将在最后统一处理
            ;;
        "xml")
            echo "<check name=\"$check_name\" status=\"$status\">"
            echo "  <message>$message</message>"
            if [[ -n "$details" ]]; then
                echo "  <details>$details</details>"
            fi
            echo "</check>"
            ;;
        "text"|*)
            local status_icon=""
            case "$status" in
                "PASS") status_icon="✓" ;;
                "FAIL") status_icon="✗" ;;
                "WARN") status_icon="⚠" ;;
            esac
            echo -e "${status_icon} ${check_name}: ${message}"
            if [[ -n "$details" ]]; then
                echo "   $details"
            fi
            ;;
    esac
}

# 检查应用服务状态
check_application_status() {
    local check_name="应用服务状态"
    local status="FAIL"
    local message="应用服务异常"
    local details=""

    log_debug "检查应用服务状态..."

    # 检查PM2是否安装
    if ! command -v pm2 >/dev/null 2>&1; then
        message="PM2未安装"
        format_output "$check_name" "$status" "$message"
        update_stats "$status"
        return 1
    fi

    # 检查应用进程状态
    if pm2 status | grep -q "freqchip-web-burn.*online"; then
        local process_count=$(pm2 status | grep "freqchip-web-burn.*online" | wc -l)
        status="PASS"
        message="应用服务正常运行 ($process_count 个进程)"
        details="进程ID: $(pm2 status | grep 'freqchip-web-burn.*online' | awk '{print $4}' | tr '\n' ' ')"
    else
        message="应用服务未运行"
        details="请执行: pm2 start ecosystem.config.js"
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 检查网络连接性
check_network_connectivity() {
    local check_name="网络连接性"
    local status="PASS"
    local message="网络连接正常"
    local details=""

    log_debug "检查网络连接性..."

    # 检查端口监听
    if ! netstat -tlnp 2>/dev/null | grep -q ":3000 "; then
        status="FAIL"
        message="应用端口3000未监听"
    else
        local listening_address=$(netstat -tlnp 2>/dev/null | grep ":3000 " | awk '{print $4}')
        details="监听地址: $listening_address"
    fi

    # 检查HTTP响应
    if [[ "$status" == "PASS" ]]; then
        if curl -f --max-time 5 http://localhost:3000/health >/dev/null 2>&1; then
            local response_code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/health)
            details="$details, HTTP响应码: $response_code"
        else
            status="FAIL"
            message="HTTP健康检查失败"
        fi
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 检查系统资源使用
check_system_resources() {
    local check_name="系统资源"
    local overall_status="PASS"
    local messages=()

    log_debug "检查系统资源使用..."

    # CPU使用率检查
    local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//')
    if [[ -n "$cpu_usage" ]]; then
        if (( $(echo "$cpu_usage > $CPU_THRESHOLD" | bc -l) )); then
            overall_status="WARN"
            messages+=("CPU使用率过高: ${cpu_usage}%")
        else
            messages+=("CPU使用率: ${cpu_usage}%")
        fi
    fi

    # 内存使用检查
    if command -v free >/dev/null 2>&1; then
        local mem_info=$(free -m | awk 'NR==2{printf "%.1f,%d,%d", $3*100/$2, $2, $3}')
        local mem_usage=$(echo "$mem_info" | cut -d',' -f1)
        local total_mem=$(echo "$mem_info" | cut -d',' -f2)
        local used_mem=$(echo "$mem_info" | cut -d',' -f3)

        if (( $(echo "$mem_usage > $MEMORY_THRESHOLD" | bc -l) )); then
            overall_status="WARN"
            messages+=("内存使用率过高: ${mem_usage}%")
        else
            messages+=("内存使用: ${used_mem}MB/${total_mem}MB (${mem_usage}%)")
        fi
    fi

    # 磁盘使用检查
    if command -v df >/dev/null 2>&1; then
        local disk_usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
        if [[ $disk_usage -gt $DISK_THRESHOLD ]]; then
            overall_status="WARN"
            messages+=("磁盘使用率过高: ${disk_usage}%")
        else
            messages+=("磁盘使用率: ${disk_usage}%")
        fi
    fi

    # 系统负载检查
    if command -v uptime >/dev/null 2>&1; then
        local load_avg=$(uptime | awk -F'load average:' '{print $2}')
        messages+=("系统负载: $load_avg")
    fi

    local message=$(IFS=', '; echo "${messages[*]}")
    format_output "$check_name" "$overall_status" "$message"
    update_stats "$overall_status"
    return $([[ "$overall_status" == "PASS" ]] && echo 0 || echo 1)
}

# 检查进程状态
check_process_status() {
    local check_name="进程状态"
    local status="PASS"
    local message="关键进程运行正常"
    local details=""

    log_debug "检查进程状态..."

    # 检查Node.js进程
    local node_processes=$(pgrep -f "node.*app.js" | wc -l)
    if [[ $node_processes -eq 0 ]]; then
        status="FAIL"
        message="Node.js应用进程未找到"
    else
        details="Node.js进程数: $node_processes"
    fi

    # 检查僵尸进程
    local zombie_processes=$(ps aux | awk '$8 ~ /^Z/ { print $2 }' | wc -l)
    if [[ $zombie_processes -gt 0 ]]; then
        status="WARN"
        message="发现僵尸进程"
        details="$details, 僵尸进程数: $zombie_processes"
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 检查日志错误
check_log_errors() {
    local check_name="日志错误检查"
    local status="PASS"
    local message="日志状态正常"
    local details=""

    log_debug "检查应用日志错误..."

    if [[ -d "$APP_DIR/logs" ]]; then
        local error_count=0
        local recent_errors=""

        # 检查最近1小时的错误
        local one_hour_ago=$(date -d '1 hour ago' '+%Y-%m-%d %H:%M:%S')

        for log_file in "$APP_DIR"/logs/*.log; do
            if [[ -f "$log_file" ]]; then
                local file_errors=$(awk -v date="$one_hour_ago" '$0 >= date && /ERROR|FATAL/ {print}' "$log_file" | wc -l)
                error_count=$((error_count + file_errors))

                if [[ $file_errors -gt 0 ]]; then
                    local sample_error=$(awk -v date="$one_hour_ago" '$0 >= date && /ERROR|FATAL/ {print; exit}' "$log_file")
                    recent_errors="$recent_errors [$log_file: $sample_error]"
                fi
            fi
        done

        if [[ $error_count -gt 0 ]]; then
            status="WARN"
            message="发现 $error_count 个错误"
            details="示例错误: $recent_errors"
        else
            details="最近1小时无错误日志"
        fi
    else
        status="WARN"
        message="日志目录不存在"
        details="路径: $APP_DIR/logs"
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 检查SSL证书状态
check_ssl_certificate() {
    local check_name="SSL证书状态"
    local status="PASS"
    local message="SSL证书正常"
    local details=""

    log_debug "检查SSL证书状态..."

    # 检查是否存在SSL配置
    if [[ -f "/etc/nginx/sites-available/freqchip-web-burn" ]] && grep -q "ssl_certificate" "/etc/nginx/sites-available/freqchip-web-burn"; then
        local cert_file=$(grep "ssl_certificate" "/etc/nginx/sites-available/freqchip-web-burn" | awk '{print $2}' | tr -d ';')

        if [[ -f "$cert_file" ]]; then
            # 检查证书有效期
            local expiry_date=$(openssl x509 -in "$cert_file" -noout -enddate | cut -d= -f2)
            local expiry_timestamp=$(date -d "$expiry_date" +%s)
            local current_timestamp=$(date +%s)
            local days_until_expiry=$(( (expiry_timestamp - current_timestamp) / 86400 ))

            if [[ $days_until_expiry -lt 7 ]]; then
                status="FAIL"
                message="SSL证书即将过期"
                details="剩余天数: $days_until_expiry, 过期日期: $expiry_date"
            elif [[ $days_until_expiry -lt 30 ]]; then
                status="WARN"
                message="SSL证书即将到期"
                details="剩余天数: $days_until_expiry"
            else
                details="证书有效期: $days_until_expiry 天"
            fi
        else
            status="WARN"
            message="SSL证书文件不存在"
            details="证书路径: $cert_file"
        fi
    else
        # 没有SSL配置，这在开发环境中是正常的
        if [[ "$CHECK_MODE" == "quick" ]]; then
            status="PASS"
            message="跳过SSL检查（快速模式）"
        else
            status="WARN"
            message="未配置SSL证书"
            details="建议在生产环境中启用HTTPS"
        fi
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 性能基准测试
performance_benchmark() {
    local check_name="性能基准测试"
    local status="PASS"
    local message="性能指标正常"
    local details=""

    log_debug "执行性能基准测试..."

    # HTTP响应时间测试
    local response_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:3000/health)
    if (( $(echo "$response_time > $RESPONSE_TIME_THRESHOLD" | bc -l) )); then
        status="WARN"
        message="响应时间较慢"
        details="响应时间: ${response_time}s"
    else
        details="响应时间: ${response_time}s"
    fi

    # 并发连接测试（如果安装了ab工具）
    if command -v ab >/dev/null 2>&1 && [[ "$CHECK_MODE" == "full" ]]; then
        local concurrency_test=$(ab -n 100 -c 10 http://localhost:3000/health 2>/dev/null | grep "Requests per second" | awk '{print $4}')
        if [[ -n "$concurrency_test" ]]; then
            details="$details, 并发处理: ${concurrency_test} req/s"
        fi
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 安全配置检查
security_configuration_check() {
    local check_name="安全配置检查"
    local status="PASS"
    local message="安全配置正常"
    local details=""

    log_debug "检查安全配置..."

    # 检查防火墙状态
    if command -v ufw >/dev/null 2>&1; then
        if ufw status | grep -q "Status: active"; then
            details="$details 防火墙已启用"
        else
            status="WARN"
            message="防火墙未启用"
            details="建议启用防火墙: sudo ufw enable"
        fi
    fi

    # 检查文件权限
    if [[ -f "$APP_DIR/.env.production" ]]; then
        local env_file_perms=$(stat -c "%a" "$APP_DIR/.env.production")
        if [[ "$env_file_perms" != "600" ]]; then
            status="WARN"
            message="环境文件权限过宽"
            details="$details 环境文件权限: $env_file_perms (建议: 600)"
        fi
    fi

    format_output "$check_name" "$status" "$message" "$details"
    update_stats "$status"
    return $([[ "$status" == "PASS" ]] && echo 0 || echo 1)
}

# 生成健康报告
generate_health_report() {
    local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")
    local overall_status="PASS"

    if [[ $FAILED_CHECKS -gt 0 ]]; then
        overall_status="FAIL"
    elif [[ $WARNING_CHECKS -gt 0 ]]; then
        overall_status="WARN"
    fi

    case "$OUTPUT_FORMAT" in
        "json")
            cat > "$REPORT_FILE" << EOF
{
  "timestamp": "$timestamp",
  "overall_status": "$overall_status",
  "summary": {
    "total_checks": $TOTAL_CHECKS,
    "passed_checks": $PASSED_CHECKS,
    "failed_checks": $FAILED_CHECKS,
    "warning_checks": $WARNING_CHECKS
  },
  "system_info": {
    "hostname": "$(hostname)",
    "os": "$(cat /etc/os-release | grep PRETTY_NAME | cut -d= -f2 | tr -d '"')",
    "uptime": "$(uptime -p 2>/dev/null || uptime)"
  },
  "checks_performed": [
    "application_status",
    "network_connectivity",
    "system_resources",
    "process_status",
    "log_errors",
    "ssl_certificate",
    "performance_benchmark",
    "security_configuration"
  ]
}
EOF
            ;;
        "xml")
            cat > "$REPORT_FILE" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<health_report timestamp="$timestamp">
  <overall_status>$overall_status</overall_status>
  <summary>
    <total_checks>$TOTAL_CHECKS</total_checks>
    <passed_checks>$PASSED_CHECKS</passed_checks>
    <failed_checks>$FAILED_CHECKS</failed_checks>
    <warning_checks>$WARNING_CHECKS</warning_checks>
  </summary>
  <system_info>
    <hostname>$(hostname)</hostname>
    <os>$(cat /etc/os-release | grep PRETTY_NAME | cut -d= -f2 | tr -d '"')</os>
    <uptime>$(uptime -p 2>/dev/null || uptime)</uptime>
  </system_info>
</health_report>
EOF
            ;;
    esac

    log_info "健康报告已生成: $REPORT_FILE"
}

# 发送Webhook通知
send_webhook_notification() {
    if [[ -n "$WEBHOOK_URL" ]]; then
        log_info "发送检查结果到webhook..."

        local payload
        case "$OUTPUT_FORMAT" in
            "json")
                payload=$(cat "$REPORT_FILE")
                ;;
            *)
                # 创建简单文本payload
                payload=$(cat << EOF
{
  "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")",
  "overall_status": "$([[ $FAILED_CHECKS -gt 0 ]] && echo "FAIL" || [[ $WARNING_CHECKS -gt 0 ]] && echo "WARN" || echo "PASS")",
  "summary": {
    "total_checks": $TOTAL_CHECKS,
    "passed_checks": $PASSED_CHECKS,
    "failed_checks": $FAILED_CHECKS,
    "warning_checks": $WARNING_CHECKS
  }
}
EOF
                ;;
        esac

        if curl -X POST -H "Content-Type: application/json" -d "$payload" "$WEBHOOK_URL" >/dev/null 2>&1; then
            log_success "Webhook通知发送成功"
        else
            log_warning "Webhook通知发送失败"
        fi
    fi
}

# 执行所有检查
run_all_checks() {
    log_info "执行健康检查..."

    # 重置统计
    TOTAL_CHECKS=0
    PASSED_CHECKS=0
    FAILED_CHECKS=0
    WARNING_CHECKS=0

    # 执行各项检查
    check_application_status
    check_network_connectivity
    check_system_resources
    check_process_status
    check_log_errors

    # 完整模式额外检查
    if [[ "$CHECK_MODE" == "full" ]]; then
        check_ssl_certificate
        performance_benchmark
        security_configuration_check
    fi

    # 生成报告
    generate_health_report

    # 发送通知
    send_webhook_notification

    # 输出总结
    echo
    echo "========== 健康检查总结 =========="
    echo "检查总数: $TOTAL_CHECKS"
    echo -e "通过检查: ${GREEN}$PASSED_CHECKS${NC}"
    echo -e "警告检查: ${YELLOW}$WARNING_CHECKS${NC}"
    echo -e "失败检查: ${RED}$FAILED_CHECKS${NC}"
    echo "=================================="

    # 返回适当的退出码
    if [[ $FAILED_CHECKS -gt 0 ]]; then
        return 2
    elif [[ $WARNING_CHECKS -gt 0 ]]; then
        return 1
    else
        return 0
    fi
}

# 持续监控模式
continuous_monitoring() {
    log_info "启动持续监控模式，间隔 ${INTERVAL} 秒"

    while true; do
        echo
        echo "========== $(date '+%Y-%m-%d %H:%M:%S') =========="
        run_all_checks
        echo "下次检查时间: $(date -d "+$INTERVAL seconds" '+%Y-%m-%d %H:%M:%S')"
        echo
        sleep "$INTERVAL"
    done
}

# 主函数
main() {
    # 解析参数
    parse_arguments "$@"

    # 加载配置
    load_threshold_config

    # 初始化
    initialize_logging

    # 执行检查
    if [[ "$CONTINUOUS_MODE" == true ]]; then
        continuous_monitoring
    else
        run_all_checks
    fi
}

# 信号处理
trap 'log_info "健康检查被中断"; exit 130' INT TERM

# 执行主函数
main "$@"