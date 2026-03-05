/**
 * HTTP REST API Server 实现
 *
 * 提供 REST API 接口访问所有 CLI 功能。
 */

import http from "http";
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
  logout,
  publishNote,
  getNotificationsPending,
  markNotification,
  getNotificationsStats,
} from "../index.js";
import { closeBrowser } from "../browser.js";

// ============================================================================
// 工具函数
// ============================================================================

function parseBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: http.ServerResponse, statusCode: number, data: any) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (statusCode !== 204) {
    res.end(JSON.stringify(data, null, 2));
  } else {
    res.statusCode = statusCode;
    res.end();
  }
}

function sendError(res: http.ServerResponse, statusCode: number, message: string) {
  sendJson(res, statusCode, { success: false, error: message });
}

// ============================================================================
// REST API 端点处理函数
// ============================================================================

async function handleHealth(_req: http.IncomingMessage, res: http.ServerResponse) {
  sendJson(res, 200, { status: "ok", timestamp: new Date().toISOString() });
}

async function handleCommands(_req: http.IncomingMessage, res: http.ServerResponse) {
  const commands = [
    { path: "/api/check-login", method: "POST", description: "检查登录状态" },
    { path: "/api/qrcode", method: "POST", description: "获取登录二维码" },
    { path: "/api/logout", method: "POST", description: "退出登录" },
    { path: "/api/profile", method: "GET", description: "获取我的主页信息" },
    { path: "/api/my-notes", method: "GET", description: "获取我的笔记列表" },
    { path: "/api/feeds", method: "GET", description: "获取推荐 Feed" },
    { path: "/api/search", method: "GET", description: "搜索内容" },
    { path: "/api/feed", method: "GET", description: "获取帖子详情" },
    { path: "/api/like", method: "POST", description: "点赞" },
    { path: "/api/collect", method: "POST", description: "收藏" },
    { path: "/api/follow", method: "POST", description: "关注" },
    { path: "/api/comment", method: "POST", description: "评论" },
    { path: "/api/reply", method: "POST", description: "回复评论" },
    { path: "/api/publish", method: "POST", description: "发布笔记" },
    { path: "/api/notifications", method: "GET", description: "获取通知" },
    { path: "/api/notification-stats", method: "GET", description: "获取通知统计" },
    { path: "/api/mark-notification", method: "POST", description: "标记通知" },
  ];
  sendJson(res, 200, { commands });
}

async function handleCheckLogin(_req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const result = await checkLoginStatus();
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleQrcode(_req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const result = await getLoginQrcode();
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleLogout(_req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const result = await logout();
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleProfile(_req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const result = await getMyProfile();
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleMyNotes(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const url = new URL(req.url || "", `http://localhost`);
    const limit = parseInt(url.searchParams.get("limit") || "50");
    const notes = await getMyNotes();
    sendJson(res, 200, { success: true, data: notes.slice(0, limit) });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleFeeds(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const url = new URL(req.url || "", `http://localhost`);
    const limit = parseInt(url.searchParams.get("limit") || "10");
    const feeds = await listFeeds();
    sendJson(res, 200, { success: true, data: feeds.slice(0, limit) });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleSearch(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const url = new URL(req.url || "", `http://localhost`);
    const keyword = url.searchParams.get("keyword");
    const limit = parseInt(url.searchParams.get("limit") || "20");
    const sortBy = url.searchParams.get("sortBy") || "general";
    const noteType = url.searchParams.get("type") || "all";
    const timeRange = url.searchParams.get("time") || "all";

    if (!keyword) {
      return sendError(res, 400, "keyword is required");
    }

    const feeds = await searchFeeds(keyword, {
      sortBy: sortBy as any,
      noteType: noteType as any,
      timeRange: timeRange as any,
    });
    sendJson(res, 200, { success: true, data: feeds.slice(0, limit) });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleGetFeed(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const url = new URL(req.url || "", `http://localhost`);
    const feedId = url.searchParams.get("feedId");
    const xsecToken = url.searchParams.get("xsecToken");

    if (!feedId || !xsecToken) {
      return sendError(res, 400, "feedId and xsecToken are required");
    }

    const result = await getFeed(feedId, xsecToken);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleLike(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { feedId, xsecToken, unlike } = body;

    if (!feedId || !xsecToken) {
      return sendError(res, 400, "feedId and xsecToken are required");
    }

    const result = await likeFeed(feedId, xsecToken, unlike ?? false);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleCollect(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { feedId, xsecToken, uncollect } = body;

    if (!feedId || !xsecToken) {
      return sendError(res, 400, "feedId and xsecToken are required");
    }

    const result = await collectFeed(feedId, xsecToken, uncollect ?? false);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleFollow(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { userId, xsecToken, unfollow } = body;

    if (!userId || !xsecToken) {
      return sendError(res, 400, "userId and xsecToken are required");
    }

    const result = await followUser(userId, xsecToken, unfollow ?? false);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleComment(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { feedId, xsecToken, content } = body;

    if (!feedId || !xsecToken || !content) {
      return sendError(res, 400, "feedId, xsecToken, and content are required");
    }

    const result = await postComment(feedId, xsecToken, content);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleReply(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { feedId, xsecToken, commentId, content } = body;

    if (!feedId || !xsecToken || !commentId || !content) {
      return sendError(res, 400, "feedId, xsecToken, commentId, and content are required");
    }

    const result = await replyComment(feedId, xsecToken, commentId, content);
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handlePublish(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { type, title, content, mediaPaths, tags } = body;

    if (!type || !title || !content) {
      return sendError(res, 400, "type, title, and content are required");
    }

    const result = await publishNote({
      type: type as "image" | "video",
      title,
      content,
      mediaPaths,
      tags,
    });
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleNotifications(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const url = new URL(req.url || "", `http://localhost`);
    const limit = parseInt(url.searchParams.get("limit") || "20");
    const result = await getNotificationsPending({ maxResults: limit });
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleNotificationStats(_req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const result = getNotificationsStats();
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

async function handleMarkNotification(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const body = await parseBody(req);
    const { notificationId, status, replyContent } = body;

    if (!notificationId || !status) {
      return sendError(res, 400, "notificationId and status are required");
    }

    const result = markNotification({ notificationId, status: status as any, replyContent });
    sendJson(res, 200, { success: true, data: result });
  } catch (error: any) {
    sendError(res, 500, error.message);
  }
}

// ============================================================================
// HTTP 服务器
// ============================================================================

const routes: Record<string, Record<string, (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void>>> = {
  GET: {
    "/health": handleHealth,
    "/api/commands": handleCommands,
    "/api/profile": handleProfile,
    "/api/my-notes": handleMyNotes,
    "/api/feeds": handleFeeds,
    "/api/search": handleSearch,
    "/api/feed": handleGetFeed,
    "/api/notifications": handleNotifications,
    "/api/notification-stats": handleNotificationStats,
  },
  POST: {
    "/api/check-login": handleCheckLogin,
    "/api/qrcode": handleQrcode,
    "/api/logout": handleLogout,
    "/api/like": handleLike,
    "/api/collect": handleCollect,
    "/api/follow": handleFollow,
    "/api/comment": handleComment,
    "/api/reply": handleReply,
    "/api/publish": handlePublish,
    "/api/mark-notification": handleMarkNotification,
  },
};

async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const startTime = Date.now();
  const { method, url } = req;

  // 处理 CORS 预检请求
  if (method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.statusCode = 204;
    res.end();
    return;
  }

  // 解析路径（去掉查询参数）
  const urlPath = (url || "/").split("?")[0];

  // 查找处理器
  const handlers = routes[method || "GET"];
  if (!handlers) {
    console.error(`[${new Date().toISOString()}] ${method} ${urlPath} - 405 Method Not Allowed`);
    sendError(res, 405, "Method Not Allowed");
    return;
  }

  const handler = handlers[urlPath];
  if (!handler) {
    console.error(`[${new Date().toISOString()}] ${method} ${urlPath} - 404 Not Found`);
    sendError(res, 404, "Not Found");
    return;
  }

  try {
    console.error(`[${new Date().toISOString()}] ${method} ${urlPath} - processing...`);
    await handler(req, res);
    const duration = Date.now() - startTime;
    console.error(`[${new Date().toISOString()}] ${method} ${urlPath} - 200 OK (${duration}ms)`);
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error(`[${new Date().toISOString()}] ${method} ${urlPath} - 500 Error: ${error.message} (${duration}ms)`);
    sendError(res, 500, error.message);
  }
}

export async function createHttpServer(port: number) {
  const server = http.createServer(handleRequest);

  server.listen(port, () => {
    console.error(`REST API Server started on http://localhost:${port}`);
    console.error(`Health check: http://localhost:${port}/health`);
    console.error(`API docs: http://localhost:${port}/api/commands`);
  });

  // 处理优雅退出
  const shutdown = async () => {
    console.error("Shutting down server...");
    server.close(() => {
      console.error("Server closed");
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
