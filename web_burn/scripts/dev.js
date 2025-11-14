#!/usr/bin/env node

const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
}

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`)
}

// 启动开发服务器
function startDevServer(appPath, appName, port) {
  log(`\n🚀 启动 ${appName} 开发服务器...`, 'cyan')
  log(`📁 路径: ${appPath}`, 'blue')
  log(`🌐 端口: ${port}`, 'green')

  const child = spawn('npm', ['run', 'dev'], {
    cwd: appPath,
    stdio: 'pipe',
    shell: true
  })

  child.stdout.on('data', (data) => {
    const output = data.toString().trim()
    if (output) {
      log(`[${appName}] ${output}`, 'blue')
    }
  })

  child.stderr.on('data', (data) => {
    const output = data.toString().trim()
    if (output) {
      log(`[${appName}] ${output}`, 'red')
    }
  })

  child.on('close', (code) => {
    if (code !== 0) {
      log(`${appName} 进程退出，代码: ${code}`, 'red')
    } else {
      log(`${appName} 进程正常退出`, 'green')
    }
  })

  return child
}

// 检查依赖是否已安装
function checkDependencies(appPath, appName) {
  const packageJsonPath = path.join(appPath, 'package.json')
  const nodeModulesPath = path.join(appPath, 'node_modules')

  if (!fs.existsSync(packageJsonPath)) {
    log(`❌ ${appName} 缺少 package.json`, 'red')
    return false
  }

  if (!fs.existsSync(nodeModulesPath)) {
    log(`⚠️  ${appName} 缺少 node_modules，正在安装...`, 'yellow')

    const installChild = spawn('npm', ['install'], {
      cwd: appPath,
      stdio: 'inherit',
      shell: true
    })

    return new Promise((resolve) => {
      installChild.on('close', (code) => {
        if (code === 0) {
          log(`✅ ${appName} 依赖安装完成`, 'green')
          resolve(true)
        } else {
          log(`❌ ${appName} 依赖安装失败`, 'red')
          resolve(false)
        }
      })
    })
  }

  return true
}

// 主函数
async function main() {
  log('\n🎯 FreqChip Web烧录工具 - Vue3微前端开发环境', 'bright')
  log('=' .repeat(50), 'cyan')

  const apps = [
    {
      name: '主应用',
      path: './main-app',
      port: 5173
    },
    {
      name: '烧录器配置',
      path: './sub-apps/programmer-config',
      port: 5176
    },
    {
      name: '串口烧录',
      path: './sub-apps/serial-burn',
      port: 5174
    },
    {
      name: '蓝牙升级',
      path: './sub-apps/bluetooth-upgrade',
      port: 5175
    }
  ]

  // 检查并安装依赖
  log('\n📦 检查依赖...', 'yellow')
  const dependencyChecks = await Promise.all(
    apps.map(app => checkDependencies(app.path, app.name))
  )

  const allDependenciesInstalled = dependencyChecks.every(Boolean)
  if (!allDependenciesInstalled) {
    log('\n❌ 依赖检查失败，请手动安装依赖', 'red')
    process.exit(1)
  }

  log('\n✅ 依赖检查完成，启动开发服务器...', 'green')
  log('=' .repeat(50), 'cyan')

  // 启动所有应用
  const children = apps.map(app =>
    startDevServer(app.path, app.name, app.port)
  )

  // 处理进程退出
  process.on('SIGINT', () => {
    log('\n\n🛑 正在关闭所有服务器...', 'yellow')
    children.forEach(child => {
      child.kill('SIGINT')
    })
    process.exit(0)
  })

  process.on('SIGTERM', () => {
    log('\n\n🛑 正在关闭所有服务器...', 'yellow')
    children.forEach(child => {
      child.kill('SIGTERM')
    })
    process.exit(0)
  })

  log('\n✨ 所有开发服务器已启动！', 'green')
  log('\n📋 访问地址:', 'cyan')
  log('   主应用: http://localhost:5173/webserialburn', 'blue')
  log('   烧录器配置: http://localhost:5176', 'blue')
  log('   串口烧录: http://localhost:5174', 'blue')
  log('   蓝牙升级: http://localhost:5175', 'blue')
  log('\n💡 按 Ctrl+C 停止所有服务器', 'yellow')
}

main().catch(error => {
  console.error('启动失败:', error)
  process.exit(1)
})