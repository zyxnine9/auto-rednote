/**
 * MCP Server 实现
 *
 * 使用标准输入输出进行 JSON-RPC 通信。
 * 简化版实现，不依赖 @modelcontextprotocol/sdk。
 */

import {
  listFeeds,
  searchFeeds,
  getFeed,
  getSubComments,
  getUserProfile,
  getMyProfile,
  getMyNotes,
  followUser,
} from "../actions/feeds.js";
import { postComment, replyComment, likeFeed, collectFeed } from "../actions/interact.js";
import { checkLoginStatus, getLoginQrcode } from "../actions/login.js";
import {
  getNotificationsPending,
  markNotification,
  getNotificationsStats,
} from "../actions/notifications.js";
import { publishNote } from "../actions/publish.js";
import { initState, closeState } from "../state.js";

// 初始化状态数据库
initState();

// ============================================================================
// MCP 工具定义
// ============================================================================

const tools: Record<string, {
  description: string;
  handler: (params: any) => Promise<any>;
}> = {
  xhs_check_login: {
    description: "检查小红书登录状态",
    handler: async () => {
      const result = await checkLoginStatus();
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  },
  xhs_get_qrcode: {
    description: "获取登录二维码",
    handler: async () => {
      const result = await getLoginQrcode();
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  },
  xhs_my_profile: {
    description: "获取我的主页信息",
    handler: async () => {
      const result = await getMyProfile();
      if (!result) {
        return { content: [{ type: "text", text: "未获取到主页信息" }], details: null };
      }
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
    },
  },
  xhs_my_notes: {
    description: "获取我的笔记列表",
    handler: async () => {
      const notes = await getMyNotes();
      return { content: [{ type: "text", text: JSON.stringify(notes, null, 2) }], details: { count: notes.length, notes } };
    },
  },
  xhs_list_feeds: {
    description: "获取推荐 Feed 列表",
    handler: async (params: { limit?: number }) => {
      const allFeeds = await listFeeds();
      const limit = params?.limit ?? 10;
      const feeds = allFeeds.slice(0, limit);
      return { content: [{ type: "text", text: JSON.stringify(feeds, null, 2) }], details: { count: feeds.length, feeds } };
    },
  },
  xhs_search: {
    description: "搜索小红书内容",
    handler: async (params: { keyword: string; limit?: number; sortBy?: string }) => {
      if (!params?.keyword) throw new Error("keyword 不能为空");
      const allFeeds = await searchFeeds(params.keyword);
      const feeds = allFeeds.slice(0, params.limit ?? 20);
      return { content: [{ type: "text", text: JSON.stringify(feeds, null, 2) }], details: { keyword: params.keyword, count: feeds.length, feeds } };
    },
  },
  xhs_get_feed: {
    description: "获取帖子详情",
    handler: async (params: { feedId: string; xsecToken: string }) => {
      const result = await getFeed(params.feedId, params.xsecToken);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
    },
  },
  xhs_post_comment: {
    description: "发表评论",
    handler: async (params: { feedId: string; xsecToken: string; content: string }) => {
      const result = await postComment(params.feedId, params.xsecToken, params.content);
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_reply_comment: {
    description: "回复评论",
    handler: async (params: { feedId: string; xsecToken: string; commentId: string; content: string }) => {
      const result = await replyComment(params.feedId, params.xsecToken, params.commentId, params.content);
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_like: {
    description: "点赞帖子",
    handler: async (params: { feedId: string; xsecToken: string; unlike?: boolean }) => {
      const result = await likeFeed(params.feedId, params.xsecToken, params.unlike ?? false);
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_collect: {
    description: "收藏帖子",
    handler: async (params: { feedId: string; xsecToken: string; uncollect?: boolean }) => {
      const result = await collectFeed(params.feedId, params.xsecToken, params.uncollect ?? false);
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_follow: {
    description: "关注用户",
    handler: async (params: { userId: string; xsecToken: string; unfollow?: boolean }) => {
      const result = await followUser(params.userId, params.xsecToken, params.unfollow ?? false);
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_publish: {
    description: "发布笔记",
    handler: async (params: { type: string; title: string; content: string; mediaPaths?: string[]; tags?: string[] }) => {
      const result = await publishNote({
        type: params.type as "image" | "video",
        title: params.title,
        content: params.content,
        mediaPaths: params.mediaPaths,
        tags: params.tags,
      });
      return { content: [{ type: "text", text: result.noteId ? `${result.message}（笔记ID: ${result.noteId}）` : result.message }], details: result };
    },
  },
  xhs_get_notifications_pending: {
    description: "获取待处理通知",
    handler: async (params?: { maxResults?: number }) => {
      const result = await getNotificationsPending({ maxResults: params?.maxResults });
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
    },
  },
  xhs_mark_notification: {
    description: "标记通知状态",
    handler: async (params: { notificationId: string; status: string; replyContent?: string }) => {
      const result = markNotification({ notificationId: params.notificationId, status: params.status as any, replyContent: params.replyContent });
      return { content: [{ type: "text", text: result.message }], details: result };
    },
  },
  xhs_notification_stats: {
    description: "获取通知统计",
    handler: async () => {
      const result = getNotificationsStats();
      return { content: [{ type: "text", text: result.summary }], details: result };
    },
  },
};

// ============================================================================
// MCP 协议处理
// ============================================================================

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: any;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: any;
  error?: { code: number; message: string; data?: any };
}

async function handleRequest(request: JsonRpcRequest): Promise<JsonRpcResponse> {
  const { id, method, params } = request;

  try {
    if (method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: Object.entries(tools).map(([name, tool]) => ({
            name,
            description: tool.description,
            inputSchema: { type: "object", properties: {} },
          })),
        },
      };
    }

    if (method === "tools/call") {
      const { name, arguments: args } = params;
      const tool = tools[name];

      if (!tool) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${name}` },
        };
      }

      const result = await tool.handler(args || {});
      return {
        jsonrpc: "2.0",
        id,
        result,
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid Request" },
    };
  } catch (error: any) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: error.message || "Server error" },
    };
  }
}

async function processStdio() {
  let buffer = "";

  process.stdin.setEncoding("utf8");

  process.stdin.on("data", async (chunk) => {
    buffer += chunk;

    // 处理完整的 JSON-RPC 消息
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.trim()) continue;

      try {
        const request = JSON.parse(line) as JsonRpcRequest;
        const response = await handleRequest(request);
        console.log(JSON.stringify(response));
      } catch (e) {
        console.error("Error parsing JSON:", e);
      }
    }
  });

  process.stdin.on("end", () => {
    closeState();
    process.exit(0);
  });
}

// ============================================================================
// HTTP 模式
// ============================================================================

async function startHttpServer(port: number = 3000) {
  const http = await import("http");

  const server = http.createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/mcp") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        try {
          const request = JSON.parse(body) as JsonRpcRequest;
          const response = await handleRequest(request);
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(response));
        } catch (e: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: { message: e.message } }));
        }
      });
    } else if (req.method === "GET" && req.url === "/health") {
      res.end("OK");
    } else {
      res.statusCode = 404;
      res.end("Not Found");
    }
  });

  server.listen(port, () => {
    console.error(`MCP Server started on http://localhost:${port}/mcp`);
  });
}

// ============================================================================
// 主入口
// ============================================================================

export async function createMcpServer(opts?: { stdio?: boolean; port?: number }) {
  if (opts?.port) {
    await startHttpServer(opts.port);
  } else {
    await processStdio();
  }
}

// CLI 入口
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const port = args.includes("--port") ? parseInt(args[args.indexOf("--port") + 1] || "3000") : undefined;

  createMcpServer({ port }).catch(console.error);
}
