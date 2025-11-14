#!/usr/bin/env node

const { spawn } = require('child_process')
const http = require('http')
const path = require('path')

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

// 检查端口是否可用
function checkPort(port) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: 'localhost',
      port: port,
      path: '/',
      method: 'HEAD',
      timeout: 2000
    }, (res) => {
      resolve(res.statusCode === 200)
    })

    req.on('error', () => resolve(false))
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })

    req.end()
  })
}

// 检查文件是否存在
function checkFile(filePath) {
  const fs = require('fs')
  return fs.existsSync(filePath)
}

// 验证项目结构
function validateProjectStructure() {
  log('\n📁 验证项目结构...', 'cyan')

  const requiredPaths = [
    'main-app/package.json',
    'main-app/vite.config.ts',
    'main-app/src/main.ts',
    'main-app/src/App.vue',
    'sub-apps/programmer-config/package.json',
    'sub-apps/programmer-config/src/main.ts',
    'sub-apps/programmer-config/src/App.vue',
    'shared/components/StatusIndicator.vue',
    'shared/utils/index.ts',
    'shared/types/index.ts',
    'scripts/dev.js',
    'scripts/build.js'
  ]

  let allValid = true

  requiredPaths.forEach(filePath => {
    if (checkFile(filePath)) {
      log(`✅ ${filePath}`, 'green')
    } else {
      log(`❌ ${filePath} 缺失`, 'red')
      allValid = false
    }
  })

  return allValid
}

// 验证依赖配置
function validateDependencies() {
  log('\n📦 验证依赖配置...', 'cyan')

  const mainAppPackage = require('../main-app/package.json')
  const subAppPackage = require('../sub-apps/programmer-config/package.json')

  const mainDeps = mainAppPackage.dependencies || {}
  const subDeps = subAppPackage.dependencies || {}

  const requiredDeps = ['vue', 'element-plus', 'vue-router', 'pinia']

  let allValid = true

  requiredDeps.forEach(dep => {
    if (mainDeps[dep]) {
      log(`✅ 主应用依赖: ${dep}@${mainDeps[dep]}`, 'green')
    } else {
      log(`❌ 主应用缺少依赖: ${dep}`, 'red')
      allValid = false
    }

    if (subDeps[dep]) {
      log(`✅ 子应用依赖: ${dep}@${subDeps[dep]}`, 'green')
    } else {
      log(`❌ 子应用缺少依赖: ${dep}`, 'red')
      allValid = false
    }
  })

  // 检查qiankun
  if (mainDeps['qiankun']) {
    log(`✅ 主应用微前端框架: qiankun@${mainDeps['qiankun']}`, 'green')
  } else {
    log(`❌ 主应用缺少qiankun依赖`, 'red')
    allValid = false
  }

  return allValid
}

// 验证构建配置
function validateBuildConfig() {
  log('\n⚙️ 验证构建配置...', 'cyan')

  try {
    const mainViteConfig = require('../main-app/vite.config.ts')
    const subViteConfig = require('../sub-apps/programmer-config/vite.config.ts')

    // 检查端口配置
    if (mainViteConfig.server?.port === 5173) {
      log('✅ 主应用端口配置: 5173', 'green')
    } else {
      log('❌ 主应用端口配置错误', 'red')
      return false
    }

    if (subViteConfig.server?.port === 5176) {
      log('✅ 子应用端口配置: 5176', 'green')
    } else {
      log('❌ 子应用端口配置错误', 'red')
      return false
    }

    log('✅ Vite配置验证通过', 'green')
    return true
  } catch (error) {
    log(`❌ Vite配置文件读取失败: ${error.message}`, 'red')
    return false
  }
}

// 主函数
async function main() {
  log('\n🧪 FreqChip Web烧录工具 - 架构验证测试', 'bright')
  log('=' .repeat(50), 'cyan')

  let allTestsPassed = true

  // 验证项目结构
  const structureValid = validateProjectStructure()
  if (!structureValid) {
    allTestsPassed = false
  }

  // 验证依赖配置
  const depsValid = validateDependencies()
  if (!depsValid) {
    allTestsPassed = false
  }

  // 验证构建配置
  const buildValid = validateBuildConfig()
  if (!buildValid) {
    allTestsPassed = false
  }

  // 检查端口状态
  log('\n🌐 检查端口状态...', 'cyan')
  const ports = [
    { port: 3000, name: '后端API服务' },
    { port: 5173, name: '主应用开发服务器' },
    { port: 5176, name: '烧录器配置子应用' }
  ]

  for (const { port, name } of ports) {
    const isAvailable = await checkPort(port)
    if (isAvailable) {
      log(`✅ ${name} (${port}): 运行中`, 'green')
    } else {
      log(`⚠️  ${name} (${port}): 未运行`, 'yellow')
    }
  }

  // 总结
  log('\n' + '='.repeat(50), 'cyan')
  if (allTestsPassed) {
    log('\n🎉 所有架构验证测试通过！', 'green')
    log('\n✅ 项目结构正确', 'green')
    log('✅ 依赖配置完整', 'green')
    log('✅ 构建配置有效', 'green')
    log('\n💡 下一步操作:', 'blue')
    log('   1. 运行 npm run install:all 安装依赖', 'blue')
    log('   2. 运行 node scripts/dev.js 启动开发环境', 'blue')
    log('   3. 访问 http://localhost:5173/webserialburn 查看应用', 'blue')
  } else {
    log('\n❌ 架构验证测试失败！', 'red')
    log('\n🔧 请修复以上问题后重新运行测试', 'yellow')
    process.exit(1)
  }
}

// 检查是否直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('测试执行失败:', error)
    process.exit(1)
  })
}