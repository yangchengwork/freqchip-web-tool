#!/usr/bin/env node

/**
 * 审计 dist 目录
 * 检查是否有敏感文件、源码映射、测试文件等不应该发布的内容
 *
 * 使用方法:
 *   npm run audit:dist          默认（公开）构建：不得包含资源包
 *   npm run audit:dist:packs    带资源包的构建：资源包必须存在且校验通过
 */

import { readdirSync, statSync, existsSync, readFileSync } from 'fs';
import { join, extname } from 'path';
import { validateResourcePack } from './lib/resource-pack.js';

const DIST_DIR = 'dist';
const ALLOW_PACKS = process.argv.includes('--allow-packs');

// 不应该出现在 dist 中的文件模式
const FORBIDDEN_PATTERNS = [
  /\.map$/,           // Source maps
  /\.test\./,         // 测试文件
  /\.spec\./,         // 测试文件
  /tsconfig/,         // TypeScript 配置
  /vitest/,           // 测试配置
  /\.env/,            // 环境变量
  /secret/,           // 密钥文件
  /private/,          // 私有文件
  /\.log$/,           // 日志文件
  /node_modules/,     // 依赖目录
];

// 必须存在的文件
const REQUIRED_FILES = [
  'index.html',
  'manifest.webmanifest',
];

// 允许的文件扩展名
const ALLOWED_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.css',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.ico',
  '.wasm',
  '.webmanifest',
  '.txt',
]);

let hasErrors = false;

function logError(message) {
  console.error(`❌ ${message}`);
  hasErrors = true;
}

function logSuccess(message) {
  console.log(`✅ ${message}`);
}

function logInfo(message) {
  console.log(`ℹ️  ${message}`);
}

// 检查 dist 目录是否存在
if (!existsSync(DIST_DIR)) {
  logError(`dist 目录不存在，请先运行 build`);
  process.exit(1);
}

logInfo('开始审计 dist 目录...\n');

// 检查必须存在的文件
logInfo('检查必须存在的文件:');
for (const file of REQUIRED_FILES) {
  const filePath = join(DIST_DIR, file);
  if (existsSync(filePath)) {
    logSuccess(`${file} 存在`);
  } else {
    logError(`${file} 缺失`);
  }
}

console.log();

// 递归检查所有文件
function checkDirectory(dir, relativePath = '') {
  const entries = readdirSync(dir);
  
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const relPath = relativePath ? `${relativePath}/${entry}` : entry;
    const stat = statSync(fullPath);
    
    if (stat.isDirectory()) {
      checkDirectory(fullPath, relPath);
    } else {
      // 检查禁止的文件模式
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.test(relPath)) {
          logError(`发现禁止的文件: ${relPath} (匹配 ${pattern})`);
        }
      }
      
      // 检查文件扩展名
      const ext = extname(entry).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        logError(`未知的文件扩展名: ${relPath} (${ext})`);
      }
    }
  }
}

logInfo('检查禁止的文件和扩展名:');
checkDirectory(DIST_DIR);

console.log();

// 资源包检查：默认（公开）构建不得包含 ramcode 数据；带包构建必须完整有效
function looksLikeResourcePack(data) {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof data.chip_id === 'string' &&
    typeof data.ramcode === 'object' &&
    data.ramcode !== null
  );
}

const packFiles = [];
function findResourcePacks(dir, relativePath = '') {
  const entries = readdirSync(dir);

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const relPath = relativePath ? `${relativePath}/${entry}` : entry;

    if (statSync(fullPath).isDirectory()) {
      findResourcePacks(fullPath, relPath);
    } else if (extname(entry).toLowerCase() === '.json') {
      let data;
      try {
        data = JSON.parse(readFileSync(fullPath, 'utf-8'));
      } catch {
        continue;
      }
      if (looksLikeResourcePack(data)) {
        packFiles.push({ relPath, data });
      }
    }
  }
}

logInfo(ALLOW_PACKS ? '检查资源包（带包构建）:' : '检查资源包（公开构建）:');
findResourcePacks(DIST_DIR);

if (!ALLOW_PACKS) {
  if (packFiles.length > 0) {
    logError(
      `默认（公开）构建不应包含资源包，发现 ${packFiles.length} 个：${packFiles.map(f => f.relPath).join(', ')}\n` +
        '  带包发布请使用 npm run build:pages:packs，并用 npm run audit:dist:packs 审计。',
    );
  } else {
    logSuccess('未包含资源包');
  }
} else if (packFiles.length === 0) {
  logError('带包构建未发现资源包，请先运行 npm run packs:build');
} else {
  for (const file of packFiles) {
    if (!file.relPath.startsWith('resource-packs/')) {
      logError(`资源包不在 dist/resource-packs/ 下: ${file.relPath}`);
      continue;
    }
    const problems = validateResourcePack(file.data);
    if (problems.length > 0) {
      logError(`资源包 ${file.relPath} 校验失败: ${problems.join('; ')}`);
    } else {
      logSuccess(`资源包 ${file.relPath} 有效（${file.data.chip_id} v${file.data.version ?? '0.0.0'}）`);
    }
  }
}

console.log();

// 统计文件数量和大小
let totalFiles = 0;
let totalSize = 0;

function countFiles(dir) {
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      countFiles(fullPath);
    } else {
      totalFiles++;
      totalSize += stat.size;
    }
  }
}

countFiles(DIST_DIR);

logInfo(`dist 目录统计:`);
logInfo(`  文件数量: ${totalFiles}`);
logInfo(`  总大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);

console.log();

// 检查 WASM 文件
const wasmFiles = [];
function findWasmFiles(dir) {
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      findWasmFiles(fullPath);
    } else if (entry.endsWith('.wasm')) {
      wasmFiles.push({ path: fullPath, size: stat.size });
    }
  }
}

findWasmFiles(DIST_DIR);

if (wasmFiles.length > 0) {
  logInfo('WASM 文件:');
  for (const file of wasmFiles) {
    logInfo(`  ${file.path}: ${(file.size / 1024).toFixed(2)} KB`);
  }
} else {
  logInfo('未发现 WASM 文件（可能需要运行 rust:build）');
}

console.log();

// 最终结果
if (hasErrors) {
  logError('审计失败，发现以上问题');
  process.exit(1);
} else {
  logSuccess('审计通过，dist 目录可以发布');
}
