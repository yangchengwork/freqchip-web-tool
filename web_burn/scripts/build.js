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
  cyan: '\x1b[36m'
}

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`)
}

// 构建单个应用
function buildApp(appPath, appName) {
  return new Promise((resolve, reject) => {
    log(`\n🔨 构建应用: ${appName}`, 'cyan')

    const child = spawn('npm', ['run', 'build'], {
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
      if (code === 0) {
        log(`✅ ${appName} 构建成功`, 'green')
        resolve()
      } else {
        log(`❌ ${appName} 构建失败，退出代码: ${code}`, 'red')
        reject(new Error(`${appName} 构建失败`))
      }
    })
  })
}

// 检查构建输出
function checkBuildOutput(appPath, appName) {
  const distPath = path.join(appPath, 'dist')
  if (!fs.existsSync(distPath)) {
    log(`⚠️  ${appName} 构建输出目录不存在: ${distPath}`, 'yellow')
    return false
  }

  const files = fs.readdirSync(distPath)
  if (files.length === 0) {
    log(`⚠️  ${appName} 构建输出目录为空`, 'yellow')
    return false
  }

  log(`✅ ${appName} 构建输出验证通过 (${files.length} 个文件)`, 'green')
  return true
}

// 主函数
async function main() {
  log('\n🎯 FreqChip Web烧录工具 - 构建生产版本', 'bright')
  log('=' .repeat(50), 'cyan')

  const apps = [
    {
      name: '主应用',
      path: './main-app'
    },
    {
      name: '烧录器配置',
      path: './sub-apps/programmer-config'
    }
    // 注意：这里暂时只构建已完成的子应用
  ]

  const startTime = Date.now()

  try {
    // 依次构建每个应用
    for (const app of apps) {
      await buildApp(app.path, app.name)

      // 检查构建输出
      const isValid = checkBuildOutput(app.path, app.name)
      if (!isValid) {
        log(`⚠️  ${app.name} 构建输出验证失败，但继续构建其他应用`, 'yellow')
      }
    }

    const endTime = Date.now()
    const duration = ((endTime - startTime) / 1000).toFixed(2)

    log('\n🎉 所有应用构建完成！', 'green')
    log(`⏱️  总耗时: ${duration} 秒`, 'blue')
    log('\n📂 构建输出位置:', 'cyan')

    apps.forEach(app => {
      const distPath = path.join(app.path, 'dist')
      log(`   ${app.name}: ${distPath}`, 'blue')
    })

    log('\n💡 部署说明:', 'yellow')
    log('   1. 将主应用的 dist/ 目录内容部署到 /webserialburn 路径', 'blue')
    log('   2. 将子应用的构建产物部署到相应的子路径', 'blue')
    log('   3. 确保Nginx或其他Web服务器配置正确', 'blue')

  } catch (error) {
    log(`\n❌ 构建失败: ${error.message}`, 'red')
    process.exit(1)
  }
}

// 检查是否直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('构建脚本执行失败:', error)
    process.exit(1)
  })
}