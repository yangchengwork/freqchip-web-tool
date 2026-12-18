#!/usr/bin/env node

/**
 * 发布前完整验证脚本
 * 运行所有检查确保可以安全发布
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
// 透传 --allow-packs：校验带资源包的构建（npm run verify -- --allow-packs）
const ALLOW_PACKS = process.argv.includes('--allow-packs');

const steps = [
  {
    name: 'TypeScript 类型检查',
    cmd: 'npm run typecheck',
    critical: true,
  },
  {
    name: 'Rust 编译检查',
    cmd: 'cd rust && cargo check --workspace',
    critical: true,
  },
  {
    name: 'Rust 单元测试',
    cmd: 'cd rust && cargo test --workspace',
    critical: true,
  },
  {
    name: 'TypeScript 单元测试',
    cmd: 'npm run test',
    critical: true,
  },
  {
    name: ALLOW_PACKS ? '生产构建（带资源包）' : '生产构建',
    cmd: ALLOW_PACKS ? 'npm run build:pages:packs' : 'npm run build',
    critical: true,
  },
  {
    name: 'dist 目录审计',
    cmd: ALLOW_PACKS ? 'npm run audit:dist:packs' : 'npm run audit:dist',
    critical: true,
  },
];

let passed = 0;
let failed = 0;
const failures = [];

console.log('='.repeat(60));
console.log('FreqChip Web Tool - 发布前验证');
console.log('='.repeat(60));
console.log();

for (const step of steps) {
  console.log(`▶ ${step.name}...`);
  
  try {
    execSync(step.cmd, { 
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, FORCE_COLOR: '1' }
    });
    console.log(`✅ ${step.name} - 通过\n`);
    passed++;
  } catch (err) {
    console.log(`❌ ${step.name} - 失败\n`);
    failed++;
    if (step.critical) {
      failures.push(step.name);
    }
  }
}

console.log('='.repeat(60));
console.log('验证结果');
console.log('='.repeat(60));
console.log(`通过: ${passed}`);
console.log(`失败: ${failed}`);
console.log();

if (failed > 0) {
  console.log('❌ 验证失败，以下检查未通过:');
  for (const f of failures) {
    console.log(`  - ${f}`);
  }
  console.log();
  console.log('请修复以上问题后再尝试发布。');
  process.exit(1);
} else {
  console.log('✅ 所有验证通过！可以安全发布。');
  console.log();
  console.log('下一步:');
  console.log('  1. 确认 GitHub 仓库信息');
  console.log('  2. 运行 npm run deploy:pages 发布到 GitHub Pages');
}
