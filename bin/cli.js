#!/usr/bin/env node

/**
 * auto-rednote CLI 入口点
 *
 * 支持两种运行模式：
 * 1. 直接运行：node bin/cli.js <command>
 * 2. 作为 npm bin：auto-rednote <command>
 *
 * 自动从当前目录向上查找项目根目录（包含 package.json 的目录）
 */

import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 向上查找项目根目录
function findProjectRoot(startDir) {
  let current = startDir;
  while (current !== path.parse(current).root) {
    const packageJson = path.join(current, "package.json");
    try {
      fs.accessSync(packageJson);
      return current;
    } catch {
      current = path.dirname(current);
    }
  }
  return null;
}

// 优先使用环境变量指定的路径，其次从当前目录向上查找
const projectRoot =
  process.env.AUTO_REDNOTE_ROOT ||
  findProjectRoot(process.cwd()) ||
  path.resolve(__dirname, "..");

if (!projectRoot) {
  console.error("错误: 找不到项目根目录");
  console.error("请在包含 package.json 的目录下运行，或设置 AUTO_REDNOTE_ROOT 环境变量");
  process.exit(1);
}

const cliPath = path.join(projectRoot, "dist", "cli", "index.js");
const srcCliPath = path.join(projectRoot, "src", "cli", "index.ts");

// 尝试使用编译后的代码，如果不存在则使用 tsx 运行源码
let runPath = cliPath;
if (!fs.existsSync(cliPath)) {
  // 使用 tsx 运行源码
  runPath = srcCliPath;
  // 检查 tsx 是否安装在项目的 node_modules 中
  const tsxPath = path.join(projectRoot, "node_modules", ".bin", "tsx");
  if (!fs.existsSync(tsxPath)) {
    console.error(`错误: 在 ${projectRoot} 目录下找不到 tsx`);
    console.error("请先在项目目录安装依赖运行 npm install");
    console.error("或运行: npx tsx src/cli/index.ts <command>");
    process.exit(1);
  }
}

// 使用 tsx 运行
if (runPath.endsWith(".ts")) {
  const tsxPath = path.join(projectRoot, "node_modules", ".bin", "tsx");
  const child = spawn(process.execPath, [tsxPath, runPath, ...process.argv.slice(2)], {
    stdio: "inherit",
    cwd: projectRoot,
    env: { ...process.env },
  });
  child.on("exit", (code) => {
    process.exit(code || 0);
  });
} else {
  // 使用编译后的代码
  import(cliPath).then(({ runCli }) => {
    runCli(process.argv.slice(2)).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  });
}
