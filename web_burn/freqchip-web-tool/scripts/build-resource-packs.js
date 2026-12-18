#!/usr/bin/env node

/**
 * 资源包生成脚本
 * 从烧录器工具链的 ramcode 产物生成资源包 JSON（默认输出到 .resource-packs/，已被 git 忽略）。
 *
 * 仓库里只保存转换器和来源配置（resource-packs.sources.json），不保存任何 ramcode 数据。
 * 生成的包是否随站点发布由构建模式决定：
 *   npm run build:pages        公开构建，不带资源包
 *   npm run build:pages:packs  带资源包（仅在确认 ramcode 允许再分发后使用）
 *
 * 使用方法:
 *   npm run packs:build                                    # 从应用目录向上自动探测烧录器工具链
 *   npm run packs:build -- --root <pctools/python 目录>    # 显式指定
 *   FREQCHIP_FW_ROOT=<pctools/python 目录> npm run packs:build
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { buildResourcePack, sha256Hex, validateResourcePack } from './lib/resource-pack.js';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// 解析命令行参数
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === '--help' || arg === '-h') {
    args.help = true;
  } else if (arg.startsWith('--')) {
    const eq = arg.indexOf('=');
    if (eq !== -1) {
      args[arg.slice(2, eq)] = arg.slice(eq + 1);
    } else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) {
      args[arg.slice(2)] = argv[++i];
    }
  }
}

function log(message) {
  console.log(`📦 ${message}`);
}

function error(message) {
  console.error(`❌ ${message}`);
  process.exit(1);
}

function usage() {
  console.log(`资源包生成脚本

使用方法:
  npm run packs:build                                    # 从应用目录向上自动探测烧录器工具链
  npm run packs:build -- --root <pctools/python 目录>    # 显式指定
  FREQCHIP_FW_ROOT=<pctools/python 目录> npm run packs:build

选项:
  --root <目录>     烧录器工具链根目录（resource-packs.sources.json 里 fwRootMarker 所在的目录）
  --config <文件>   来源配置，默认 resource-packs.sources.json
  --out <目录>      输出目录，默认 .resource-packs/
  --help            显示本说明`);
}

// 从应用目录逐级向上找烧录器工具链（形如 <monorepo>/firmware/.../pctools/python）
function findFirmwareRoot(marker, startDir) {
  for (let dir = startDir; ; dir = dirname(dir)) {
    const candidate = join(dir, marker);
    if (existsSync(candidate)) {
      return candidate;
    }
    if (dirname(dir) === dir) {
      return null;
    }
  }
}

function readSource(firmwareRoot, file) {
  const path = join(firmwareRoot, file);
  if (!existsSync(path)) {
    error(`找不到 ramcode 源文件：${path}\n请确认烧录器工具链的位置（--root 或 FREQCHIP_FW_ROOT）。`);
  }
  const stat = statSync(path);
  return { bytes: readFileSync(path), mtimeMs: stat.mtimeMs, path };
}

function main() {
  if (args.help) {
    usage();
    return;
  }

  const configPath = resolve(args.config ?? join(APP_ROOT, 'resource-packs.sources.json'));
  if (!existsSync(configPath)) {
    error(`找不到来源配置：${configPath}`);
  }
  const config = JSON.parse(readFileSync(configPath, 'utf-8'));

  const firmwareRoot =
    (args.root && resolve(args.root)) ??
    process.env[config.fwRootEnv ?? 'FREQCHIP_FW_ROOT'] ??
    findFirmwareRoot(config.fwRootMarker, APP_ROOT);
  if (!firmwareRoot) {
    error(
      `未能自动定位烧录器工具链（标志目录：${config.fwRootMarker}）。\n` +
        '请用 --root <目录> 或环境变量 ' +
        `${config.fwRootEnv ?? 'FREQCHIP_FW_ROOT'} 指定。`,
    );
  }

  const outDir = resolve(args.out ?? join(APP_ROOT, config.outDir ?? '.resource-packs'));
  mkdirSync(outDir, { recursive: true });

  const chips = Object.entries(config.chips ?? {});
  if (chips.length === 0) {
    error('来源配置里没有任何芯片（chips 为空）。');
  }

  log(`烧录器工具链: ${firmwareRoot}`);
  for (const [chipId, chip] of chips) {
    const unprotect = readSource(firmwareRoot, chip.flash_unprotect.file);
    const protect = readSource(firmwareRoot, chip.flash_protect.file);

    const pack = buildResourcePack({
      chipId,
      chip,
      unprotect: unprotect.bytes,
      protect: protect.bytes,
      // 取源文件的最新修改时间，保证同样输入重复生成的结果逐字节一致
      createdAt: new Date(Math.max(unprotect.mtimeMs, protect.mtimeMs)).toISOString(),
    });

    const problems = validateResourcePack(pack);
    if (problems.length > 0) {
      error(`${chipId} 资源包未通过校验：\n${problems.map(p => `  - ${p}`).join('\n')}`);
    }

    const outPath = join(outDir, `${chipId.toLowerCase()}.json`);
    const text = `${JSON.stringify(pack, null, 2)}\n`;
    writeFileSync(outPath, text);

    log(
      `${chipId} v${pack.version}: ` +
        `unprotect ${unprotect.bytes.length} B, protect ${protect.bytes.length} B -> ${outPath}`,
    );
    console.log(`   资源包 SHA-256: ${sha256Hex(Buffer.from(text))}`);
  }
}

main();
