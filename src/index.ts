/**
 * auto-rednote - 小红书自动化 MCP Server + CLI 工具
 *
 * 使用 Playwright 控制浏览器，实现小红书网页端的完整操作能力。
 *
 * 导出：
 * - 所有 action 函数（可直接导入使用）
 * - createMcpServer() - 创建 MCP Server
 * - createCli() - 创建 CLI 入口
 */

import { Type } from "@sinclair/typebox";
import {
  listFeeds,
  searchFeeds,
  getFeed,
  getSubComments,
  getUserProfile,
  getMyProfile,
  getMyNotes,
  followUser,
} from "./actions/feeds.js";
import { postComment, replyComment, likeFeed, collectFeed } from "./actions/interact.js";
import { checkLoginStatus, getLoginQrcode, logout } from "./actions/login.js";
import {
  getNotificationsPending,
  markNotification,
  getNotificationsStats,
} from "./actions/notifications.js";
import { publishNote } from "./actions/publish.js";
import { initState, closeState } from "./state.js";
import {
  createBrowser,
  createContext,
  getPage,
  closeBrowser,
  exportCookies,
  importCookies,
  exportStorageState,
  importStorageState,
  isLoggedIn,
  getDefaultDataDir,
  getDefaultCookiePath,
  getDefaultStatePath,
} from "./browser.js";
import {
  loadConfig,
  getBrowserConfig,
  getUserDataDir,
  isHeadless,
  isPersistCookies,
  saveConfig,
  updateBrowserConfig,
} from "./config.js";

// 重新导出所有 action 函数
export {
  listFeeds,
  searchFeeds,
  getFeed,
  getSubComments,
  getUserProfile,
  getMyProfile,
  getMyNotes,
  followUser,
  postComment,
  replyComment,
  likeFeed,
  collectFeed,
  checkLoginStatus,
  getLoginQrcode,
  logout,
  getNotificationsPending,
  markNotification,
  getNotificationsStats,
  publishNote,
  initState,
  closeState,
  // 浏览器函数
  createBrowser,
  createContext,
  getPage,
  closeBrowser,
  exportCookies,
  importCookies,
  exportStorageState,
  importStorageState,
  isLoggedIn,
  getDefaultDataDir,
  getDefaultCookiePath,
  getDefaultStatePath,
  // 配置函数
  loadConfig,
  getBrowserConfig,
  getUserDataDir,
  isHeadless,
  isPersistCookies,
  saveConfig,
  updateBrowserConfig,
};

// 重新导出类型
export type {
  XhsFeed,
  XhsFeedDetail,
  XhsCommentList,
  XhsComment,
  XhsSubComment,
  XhsUserProfile,
  MyNote,
  XhsNotification,
  NotificationStatus,
  NotificationRecord,
} from "./types.js";

// ============================================================================
// MCP Server 工厂函数
// ============================================================================

export interface McpServerOptions {
  dbPath?: string;
}

export function createMcpServer(options?: McpServerOptions) {
  const dbPath = options?.dbPath;

  // 初始化 SQLite 状态数据库
  initState(dbPath);

  // 动态导入避免循环依赖
  return async function startMcpServer(opts?: { stdio?: boolean; port?: number }) {
    const { createMcpServer: serverFactory } = await import("./mcp/index.js");
    return serverFactory(opts);
  };
}

// ============================================================================
// CLI 工厂函数
// ============================================================================

export function createCli() {
  return async function startCli(args: string[]) {
    const { runCli } = await import("./cli/index.js");
    return runCli(args);
  };
}

// ============================================================================
// 工具注册（兼容旧版 OpenClaw）
// 如果在 OpenClaw 环境中运行，提供 register 函数
// ============================================================================

export interface OpenClawPluginApi {
  registerTool: (tool: {
    name: string;
    description: string;
    parameters: any;
    execute: (id: string, params: Record<string, unknown>) => Promise<any>;
  }, options?: { optional?: boolean }) => void;
  pluginConfig?: Record<string, unknown>;
  logger?: { warn: (msg: string) => void; info: (msg: string) => void; error: (msg: string) => void };
}

export function register(api: OpenClawPluginApi) {
  const dbPath = (api.pluginConfig?.dbPath as string) ?? undefined;
  const browserProfile = (api.pluginConfig?.browserProfile as string) ?? undefined;

  // 初始化 SQLite 状态数据库
  try {
    initState(dbPath);
  } catch (err) {
    api.logger?.warn(`auto-rednote: SQLite 初始化失败: ${err}`);
  }

  // 注册所有工具（简化版，完整实现参考原 index.ts）
  api.registerTool(
    {
      name: "xhs_check_login",
      description: "检查小红书登录状态",
      parameters: Type.Object({}),
      async execute() {
        const result = await checkLoginStatus(browserProfile);
        return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
      },
    },
    { optional: true },
  );

  // ... 其他工具注册（完整实现略）
}
