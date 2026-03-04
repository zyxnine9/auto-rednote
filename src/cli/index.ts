/**
 * CLI 实现
 *
 * 使用 commander.js 实现命令行工具。
 */

import { Command } from "commander";
import terminalImage from "terminal-image";
import {
  listFeeds,
  searchFeeds,
  getFeed,
  getMyProfile,
  getMyNotes,
  followUser,
  postComment,
  replyComment,
  likeFeed,
  collectFeed,
  checkLoginStatus,
  getLoginQrcode,
  publishNote,
  getNotificationsPending,
  markNotification,
  getNotificationsStats,
  closeState,
} from "../index.js";
import {
  exportCookies,
  importCookies,
  exportStorageState,
  importStorageState,
  isLoggedIn,
  getDefaultDataDir,
  getDefaultCookiePath,
  getDefaultStatePath,
  closeBrowser,
} from "../browser.js";
import { getBrowserConfig, getUserDataDir, updateBrowserConfig } from "../config.js";

let program: Command;

// ============================================================================
// CLI 命令定义
// ============================================================================

function createProgram() {
  program = new Command();

  program
    .name("auto-rednote")
    .description("小红书自动化 MCP Server + CLI 工具")
    .version("1.0.0");

  // 账号命令
  program
    .command("check-login")
    .description("检查登录状态")
    .action(async () => {
      try {
        const result = await checkLoginStatus();
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("qrcode")
    .description("获取登录二维码并等待登录")
    .option("-t, --timeout <seconds>", "超时时间（秒）", "120")
    .action(async (opts) => {
      try {
        const timeout = parseInt(opts.timeout) * 1000;
        const startTime = Date.now();

        // 获取二维码
        const result = await getLoginQrcode();

        // 如果已登录，直接返回
        if (result.alreadyLoggedIn) {
          console.log("已登录！");
          return;
        }

        // 显示二维码图片
        if (result.qrcodeUrl) {
          try {
            // 从 data:image/png;base64,xxx 中提取 base64 内容
            const base64Data = result.qrcodeUrl.replace(/^data:image\/png;base64,/, "");
            const imageBuffer = Buffer.from(base64Data, "base64");
            const image = await terminalImage.buffer(imageBuffer, { width: 20, height: 20 });
            console.log(image);
          } catch {
            console.log("无法显示图片，请使用手机扫码登录");
          }
        }

        console.log("\n请使用小红书扫码登录...");
        console.log(`超时时间: ${opts.timeout} 秒\n`);

        // 轮询检查登录状态
        while (Date.now() - startTime < timeout) {
          await new Promise((resolve) => setTimeout(resolve, 3000)); // 每 3 秒检查一次

          const loginStatus = await checkLoginStatus();
          if (loginStatus.loggedIn) {
            console.log("\n✅ 登录成功！");
            return;
          }

          // 显示剩余时间
          const remaining = Math.ceil((timeout - (Date.now() - startTime)) / 1000);
          process.stdout.write(`\r等待登录中... 剩余 ${remaining} 秒   `);
        }

        console.log("\n\n❌ 登录超时");
        process.exit(1);
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("profile")
    .description("获取我的主页信息")
    .action(async () => {
      try {
        const result = await getMyProfile();
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("my-notes")
    .description("获取我的笔记列表")
    .option("-l, --limit <number>", "返回数量限制", "50")
    .action(async (opts) => {
      try {
        const notes = await getMyNotes();
        const limit = parseInt(opts.limit) || 50;
        console.log(JSON.stringify(notes.slice(0, limit), null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 内容命令
  program
    .command("feeds")
    .description("获取推荐 Feed 列表")
    .option("-l, --limit <number>", "返回数量限制", "10")
    .action(async (opts) => {
      try {
        const limit = parseInt(opts.limit) || 10;
        const feeds = await listFeeds();
        console.log(JSON.stringify(feeds.slice(0, limit), null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("search <keyword>")
    .description("搜索内容")
    .option("-l, --limit <number>", "返回数量限制", "20")
    .option("--sort-by <type>", "排序方式", "general")
    .option("--type <type>", "笔记类型", "all")
    .option("--time <range>", "时间范围", "all")
    .action(async (keyword, opts) => {
      try {
        const limit = parseInt(opts.limit) || 20;
        const feeds = await searchFeeds(keyword, {
          sortBy: opts.sortBy as any,
          noteType: opts.type as any,
          timeRange: opts.time as any,
        });
        console.log(JSON.stringify(feeds.slice(0, limit), null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("get-feed <feedId> <xsecToken>")
    .description("获取帖子详情")
    .action(async (feedId, xsecToken) => {
      try {
        const result = await getFeed(feedId, xsecToken);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 互动命令
  program
    .command("like <feedId> <xsecToken>")
    .description("点赞帖子")
    .option("--unlike", "取消点赞")
    .action(async (feedId, xsecToken, opts) => {
      try {
        const result = await likeFeed(feedId, xsecToken, opts.unlike ?? false);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("collect <feedId> <xsecToken>")
    .description("收藏帖子")
    .option("--uncollect", "取消收藏")
    .action(async (feedId, xsecToken, opts) => {
      try {
        const result = await collectFeed(feedId, xsecToken, opts.uncollect ?? false);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("follow <userId> <xsecToken>")
    .description("关注用户")
    .option("--unfollow", "取消关注")
    .action(async (userId, xsecToken, opts) => {
      try {
        const result = await followUser(userId, xsecToken, opts.unfollow ?? false);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("comment <feedId> <xsecToken> <content>")
    .description("发表评论")
    .action(async (feedId, xsecToken, content) => {
      try {
        const result = await postComment(feedId, xsecToken, content);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("reply <feedId> <xsecToken> <commentId> <content>")
    .description("回复评论")
    .action(async (feedId, xsecToken, commentId, content) => {
      try {
        const result = await replyComment(feedId, xsecToken, commentId, content);
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 发布命令
  program
    .command("publish")
    .description("发布笔记")
    .requiredOption("-t, --title <title>", "笔记标题")
    .requiredOption("-c, --content <content>", "笔记正文")
    .option("-m, --media <paths...>", "媒体文件路径")
    .option("--tags <tags...>", "标签列表")
    .action(async (opts) => {
      try {
        const result = await publishNote({
          type: opts.media?.length ? "image" : "image",
          title: opts.title,
          content: opts.content,
          mediaPaths: opts.media,
          tags: opts.tags,
        });
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 通知命令
  program
    .command("notifications")
    .description("获取待处理通知")
    .option("-l, --limit <number>", "最大返回数量", "20")
    .action(async (opts) => {
      try {
        const limit = parseInt(opts.limit) || 20;
        const result = await getNotificationsPending({ maxResults: limit });
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("mark-notification <notificationId> <status>")
    .description("标记通知状态")
    .option("-r, --reply <content>", "回复内容")
    .action(async (notificationId, status, opts) => {
      try {
        const result = markNotification({
          notificationId,
          status: status as any,
          replyContent: opts.reply,
        });
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  program
    .command("notification-stats")
    .description("获取通知统计")
    .action(async () => {
      try {
        const result = getNotificationsStats();
        console.log(JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // Cookies 管理命令
  const cookiesCmd = program.command("cookies").description("Cookies 管理");

  cookiesCmd
    .command("export")
    .description("导出 cookies 到文件")
    .option("-p, --path <path>", "导出路径")
    .action(async (opts) => {
      try {
        const cookiePath = await exportCookies(opts.path);
        console.log(`Cookies 已导出到: ${cookiePath}`);
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  cookiesCmd
    .command("import")
    .description("从文件导入 cookies")
    .option("-p, --path <path>", "导入路径")
    .action(async (opts) => {
      try {
        await importCookies(opts.path);
        console.log("Cookies 已导入");
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // Storage State 管理命令
  const storageCmd = program.command("storage").description("存储状态管理");

  storageCmd
    .command("export")
    .description("导出完整存储状态（cookies + localStorage）")
    .option("-p, --path <path>", "导出路径")
    .action(async (opts) => {
      try {
        const statePath = await exportStorageState(opts.path);
        console.log(`存储状态已导出到: ${statePath}`);
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  storageCmd
    .command("import")
    .description("从文件导入存储状态")
    .option("-p, --path <path>", "导入路径")
    .action(async (opts) => {
      try {
        await importStorageState(opts.path);
        console.log("存储状态已导入");
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 配置管理命令
  const configCmd = program.command("config").description("配置管理");

  configCmd
    .command("show")
    .description("显示当前配置")
    .action(async () => {
      try {
        const config = await getBrowserConfig();
        console.log(JSON.stringify(config, null, 2));
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  configCmd
    .command("set-user-data-dir <path>")
    .description("设置浏览器用户数据目录")
    .action(async (userDataDir) => {
      try {
        await updateBrowserConfig({ userDataDir });
        console.log(`用户数据目录已设置为: ${userDataDir}`);
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  configCmd
    .command("set-headless <boolean>")
    .description("设置是否使用无头模式 (true/false)")
    .action(async (value) => {
      try {
        const headless = value === "true";
        await updateBrowserConfig({ headless });
        console.log(`无头模式已设置为: ${headless}`);
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 登录状态检查命令
  program
    .command("is-logged-in")
    .description("检查是否已登录")
    .action(async () => {
      try {
        const loggedIn = await isLoggedIn();
        console.log(loggedIn ? "已登录" : "未登录");
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  // 显示默认路径信息
  program
    .command("paths")
    .description("显示默认路径信息")
    .action(async () => {
      console.log("默认路径:");
      console.log(`  用户数据目录: ${getDefaultDataDir()}`);
      console.log(`  Cookies 文件: ${getDefaultCookiePath()}`);
      console.log(`  存储状态文件: ${getDefaultStatePath()}`);
    });

  // MCP 模式
  program
    .command("mcp")
    .description("启动 MCP Server")
    .option("--port <number>", "HTTP 端口", "3000")
    .option("--stdio", "使用 stdio 模式")
    .action(async (opts) => {
      try {
        const { createMcpServer } = await import("../mcp/index.js");
        await createMcpServer({
          port: opts.port ? parseInt(opts.port) : undefined,
          stdio: opts.stdio,
        });
      } catch (error) {
        console.error("Error:", error);
        process.exit(1);
      }
    });

  return program;
}

// ============================================================================
// CLI 入口
// ============================================================================

// 清理函数
async function cleanup() {
  await closeBrowser();
  closeState();
}

export async function runCli(args: string[]): Promise<void> {
  const program = createProgram();

  // 添加退出时的清理
  process.on("SIGINT", async () => {
    await cleanup();
    process.exit(0);
  });

  process.on("SIGTERM", async () => {
    await cleanup();
    process.exit(0);
  });

  // 使用 parseAsync 捕获命令执行完成
  await program.parseAsync(args);

  // 命令执行完成后清理
  await cleanup();
}

// 主入口
if (import.meta.url === `file://${process.argv[1]}`) {
  runCli(process.argv).catch(console.error);
}
