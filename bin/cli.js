#!/usr/bin/env node

/**
 * auto-rednote CLI 入口点
 *
 * 支持两种运行模式：
 * 1. 直接运行：node bin/cli.js <command>
 * 2. 作为 npm bin：auto-rednote <command>
 */

import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 查找项目根目录
const projectRoot = path.resolve(__dirname, "..");
const cliPath = path.join(projectRoot, "dist", "cli", "index.js");
const srcCliPath = path.join(projectRoot, "src", "cli", "index.ts");

// 尝试使用编译后的代码，如果不存在则使用 tsx 运行源码
let runPath = cliPath;
try {
  require("fs").accessSync(cliPath);
} catch {
  // 使用 tsx 运行源码
  runPath = srcCliPath;
  // 检查 tsx 是否安装在项目的 node_modules 中
  const tsxPath = path.join(projectRoot, "node_modules", "tsx");
  try {
    require("fs").accessSync(tsxPath);
  } catch {
    console.error("错误: 请先在项目目录安装依赖运行 npm install");
    console.error("或运行: npx tsx src/cli/index.ts <command>");
    process.exit(1);
  }
}

// 使用 tsx 运行
if (runPath.endsWith(".ts")) {
  const tsxPath = path.join(projectRoot, "node_modules", "tsx", "bin", "tsx");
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
