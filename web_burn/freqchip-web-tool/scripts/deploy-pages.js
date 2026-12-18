#!/usr/bin/env node

/**
 * GitHub Pages 部署脚本
 * 将 dist 目录推送到 gh-pages 分支
 * 
 * 使用方法:
 *   npm run deploy:pages
 *   npm run deploy:pages -- --repo=https://github.com/user/repo.git
 *   npm run deploy:pages -- --allow-packs    # 构建产物带资源包时必须显式声明
 */

import { execSync } from 'child_process';
import { existsSync, mkdirSync, cpSync, rmSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createInterface } from 'readline';

const ROOT = process.cwd();
const DIST_DIR = join(ROOT, 'dist');
const DEPLOY_DIR = join(ROOT, '.deploy');

// 解析命令行参数
const args = process.argv.slice(2);
let repoUrl = null;
// 构建产物若带资源包（ramcode 数据），必须显式 --allow-packs 才允许发布
const allowPacks = args.includes('--allow-packs');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--repo' && args[i + 1]) {
    repoUrl = args[i + 1];
    i++;
  } else if (args[i].startsWith('--repo=')) {
    repoUrl = args[i].substring(7);
  }
}

function log(msg) {
  console.log(`📦 ${msg}`);
}

function error(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

function run(cmd, cwd = ROOT) {
  try {
    return execSync(cmd, { cwd, encoding: 'utf-8' }).trim();
  } catch (err) {
    error(`命令执行失败: ${cmd}\n${err.message}`);
  }
}

async function confirm(message) {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  return new Promise(resolve => {
    rl.question(`${message} (y/N) `, answer => {
      rl.close();
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes');
    });
  });
}

async function main() {
  console.log('='.repeat(60));
  console.log('FreqChip Web Tool - GitHub Pages 部署');
  console.log('='.repeat(60));
  console.log();

  // 检查 dist 目录
  if (!existsSync(DIST_DIR)) {
    log('dist 目录不存在，先运行构建...');
    run('npm run build');
  }

  // 检查 gh 工具
  try {
    run('gh --version');
  } catch {
    error('需要安装 GitHub CLI (gh)。请访问 https://cli.github.com/');
  }

  // 资源包守卫：带包的构建会把 ramcode 数据公开到 GitHub Pages
  const packsDir = join(DIST_DIR, 'resource-packs');
  const shippedPacks = existsSync(packsDir)
    ? readdirSync(packsDir).filter(file => file.endsWith('.json'))
    : [];
  if (shippedPacks.length > 0) {
    if (!allowPacks) {
      error(
        '构建产物包含资源包（dist/resource-packs/），发布会把 ramcode 数据公开。\n' +
          '  确认允许公开再分发: npm run deploy:pages -- --allow-packs\n' +
          '  否则请重新构建不带资源包的版本: npm run build:pages',
      );
    }
    console.log('⚠️  本次部署包含资源包，ramcode 数据将公开在 GitHub Pages 上:');
    for (const file of shippedPacks) {
      console.log(`     dist/resource-packs/${file}`);
    }
    console.log();
  }

  // 获取仓库信息
  if (!repoUrl) {
    try {
      const repo = run('gh repo view --json url -q .url');
      repoUrl = repo;
      log(`使用当前仓库: ${repoUrl}`);
    } catch {
      error('无法获取仓库信息。请使用 --repo 参数指定仓库 URL，或先运行 gh auth login');
    }
  }

  // 确认部署
  console.log();
  console.log('即将部署到:');
  console.log(`  仓库: ${repoUrl}`);
  console.log(`  分支: gh-pages`);
  console.log(`  内容: dist 目录 (${DIST_DIR})`);
  console.log();

  const confirmed = await confirm('确认部署？');
  if (!confirmed) {
    console.log('已取消部署。');
    process.exit(0);
  }

  console.log();
  log('开始部署...');

  // 创建临时部署目录
  if (existsSync(DEPLOY_DIR)) {
    rmSync(DEPLOY_DIR, { recursive: true });
  }
  mkdirSync(DEPLOY_DIR);

  // 初始化 git
  run('git init', DEPLOY_DIR);
  run('git checkout -b gh-pages', DEPLOY_DIR);

  // 复制 dist 内容
  log('复制构建产物...');
  cpSync(DIST_DIR, DEPLOY_DIR, { recursive: true });

  // 添加 SPA 回退 (404.html)
  const indexPath = join(DEPLOY_DIR, 'index.html');
  const notFoundPath = join(DEPLOY_DIR, '404.html');
  if (existsSync(indexPath)) {
    cpSync(indexPath, notFoundPath);
    log('创建 404.html 用于 SPA 路由回退');
  }

  // 添加 .nojekyll
  writeFileSync(join(DEPLOY_DIR, '.nojekyll'), '');

  // 提交并推送
  log('提交更改...');
  run('git add -A', DEPLOY_DIR);
  
  const timestamp = new Date().toISOString();
  run(`git commit -m "Deploy: ${timestamp}"`, DEPLOY_DIR);

  log('推送到 gh-pages 分支...');
  run(`git remote add origin ${repoUrl}`, DEPLOY_DIR);
  
  try {
    run('git push -f origin gh-pages', DEPLOY_DIR);
  } catch {
    // 如果推送失败，尝试设置上游
    run('git push -u origin gh-pages', DEPLOY_DIR);
  }

  // 清理
  rmSync(DEPLOY_DIR, { recursive: true });

  console.log();
  console.log('='.repeat(60));
  console.log('✅ 部署成功！');
  console.log('='.repeat(60));
  console.log();
  
  // 提取仓库名生成 URL
  const match = repoUrl.match(/github\.com[\/:]([^\/]+)\/([^\/\.]+)/);
  if (match) {
    const [, owner, repo] = match;
    console.log('访问地址:');
    console.log(`  https://${owner}.github.io/${repo}/freqchip-web-tool/`);
    console.log();
    console.log('注意:');
    console.log('  - 首次部署可能需要几分钟生效');
    console.log('  - 确保仓库 Settings > Pages 已启用 gh-pages 分支');
    console.log('  - 如果使用自定义域名，请配置 CNAME 文件');
  }
}

main().catch(err => {
  error(`部署失败: ${err.message}`);
});
