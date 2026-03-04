/**
 * login.ts - 登录状态检查与二维码获取
 *
 * 检查策略：访问 /explore 页面，检查用户导航元素是否存在
 */

import { navigateWithWarmup, evaluate, waitForLoad, sleep, act, snapshot } from "../browser.js";
import * as http from "http";

const XHS_EXPLORE = "https://www.xiaohongshu.com/explore";
const XHS_HOME = "https://www.xiaohongshu.com";

const QRCODE_SERVER_PORT = 1234;

// ============================================================================
// 简单的二维码展示 HTTP 服务器
// ============================================================================

let qrcodeServer: http.Server | null = null;
let currentQrcodeBase64: string = "";

function startQrcodeServer(): void {
  if (qrcodeServer) return;

  const htmlTemplate = (base64Image: string) => `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>小红书登录二维码</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #ff2d55 0%, #ff6b6b 100%);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .container {
      background: white;
      border-radius: 24px;
      padding: 40px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      text-align: center;
    }
    h1 { color: #333; margin-bottom: 8px; font-size: 24px; }
    p { color: #666; margin-bottom: 24px; }
    img { max-width: 300px; border-radius: 12px; }
    .tip { margin-top: 20px; color: #999; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>小红书登录二维码</h1>
    <p>请使用小红书 App 扫描二维码登录</p>
    <img src="${base64Image}" alt="QR Code" />
    <p class="tip">扫码后请稍候，页面会自动刷新</p>
  </div>
  <script>
    // 每5秒刷新一次页面，检查是否已登录
    setTimeout(() => location.reload(), 5000);
  </script>
</body>
</html>`;

  qrcodeServer = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    const html = htmlTemplate(currentQrcodeBase64 ? `data:image/png;base64,${currentQrcodeBase64}` : "");
    res.end(html);
  });

  qrcodeServer.listen(QRCODE_SERVER_PORT, () => {
    console.log(`\n🌐 二维码页面已打开: http://localhost:${QRCODE_SERVER_PORT}\n`);
  });
}

function stopQrcodeServer(): void {
  if (qrcodeServer) {
    qrcodeServer.close();
    qrcodeServer = null;
  }
}

function setQrcodeImage(base64Data: string): void {
  currentQrcodeBase64 = base64Data;
}

// ============================================================================
// 检查登录状态
// ============================================================================

export async function checkLoginStatus(profile?: string): Promise<{
  loggedIn: boolean;
  message: string;
}> {
  const { targetId } = await navigateWithWarmup(XHS_EXPLORE, profile);
  await sleep(1500);

  // 优先使用 __INITIAL_STATE__.user.loggedIn（最可靠，不受 DOM 变化影响）
  const stateCheck = await evaluate(
    targetId,
    `() => {
      try {
        const state = window.__INITIAL_STATE__;
        if (!state?.user) return null;
        if (state.user.loggedIn.value === true) return true;
        if (state.user.loggedIn.value === false) return false;
        const userInfo = state.user.userInfo;
        const u = userInfo?._value ?? userInfo?.value ?? userInfo;
        return !!(u?.userId || u?.user_id);
      } catch { return null; }
    }`
  );

  if (stateCheck === true) {
    return { loggedIn: true, message: "已登录" };
  }
  if (stateCheck === false) {
    return { loggedIn: false, message: "未登录" };
  }

  // __INITIAL_STATE__ 不可用时，降级到 DOM 检测
  const hasLoginBtn = await evaluate(
    targetId,
    `() => !!document.querySelector('.login-btn, .login-container')`,
    profile,
  );
  if (hasLoginBtn === true) {
    return { loggedIn: false, message: "未登录，检测到登录按钮" };
  }

  // 最后降级：ARIA 快照
  const snap = await snapshot(targetId, { format: "aria", profile });
  const hasUserProfile = snap.nodes?.some(
    (n) => n.role === "link" && (n.name.includes("个人主页") || n.name.includes("我的主页")),
  );

  return {
    loggedIn: hasUserProfile === true,
    message: hasUserProfile ? "已登录" : "未登录",
  };
}

// ============================================================================
// 获取登录二维码
// ============================================================================

export async function getLoginQrcode(profile?: string): Promise<{
  qrcodeUrl: string | null;
  alreadyLoggedIn: boolean;
  message: string;
}> {
  const { targetId } = await navigateWithWarmup(XHS_HOME, profile);
  await sleep(1000);

  // 检查是否已登录
  const loginCheck = await checkLoginStatus(profile);
  if (loginCheck.loggedIn) {
    return {
      qrcodeUrl: null,
      alreadyLoggedIn: true,
      message: "已登录，无需扫码",
    };
  }

  // 触发登录弹窗（如果还没有的话）
  const hasLoginContainer = await evaluate(
    targetId,
    `() => !!document.querySelector('.login-container')`,
    profile,
  );

  if (!hasLoginContainer) {
    // 点击登录按钮触发弹窗
    const loginBtnRef = await findLoginButton(targetId, profile);
    if (loginBtnRef) {
      await act({ kind: "click", ref: loginBtnRef, targetId }, profile);
      await sleep(1500);
    }
  }

  // 等待二维码出现
  try {
    await act(
      {
        kind: "wait",
        selector: ".login-container .qrcode-img, .qrcode-container img",
        targetId,
        timeoutMs: 8000,
      },
      profile,
    );
  } catch {
    // 二维码可能还没出现
  }

  // 提取二维码 src
  const qrcodeSrc = await evaluate(
    targetId,
    `() => {
      const img = document.querySelector('.login-container .qrcode-img, .qrcode-container img, [class*="qrcode"] img');
      return img ? img.src : null;
    }`,
    profile,
  );

  if (typeof qrcodeSrc === "string" && qrcodeSrc) {
    // 解析 base64 图片并启动 HTTP 服务器
    const base64Data = qrcodeSrc.includes(",") ? qrcodeSrc.split(",")[1] : qrcodeSrc;
    setQrcodeImage(base64Data);
    startQrcodeServer();

    // 返回二维码结果
    const qrcodeResult = {
      qrcodeUrl: qrcodeSrc,
      alreadyLoggedIn: false,
      message: "请使用小红书 App 扫描二维码登录",
    };
    console.log(JSON.stringify(qrcodeResult, null, 2));

    // 然后开始轮询等待登录
    console.log("等待扫码登录...(60秒超时)");

    const loggedIn = await waitForLogin(targetId, profile, 60000);

    // 关闭 HTTP 服务器
    stopQrcodeServer();

    if (loggedIn) {
      return {
        ...qrcodeResult,
        message: "登录成功！",
      };
    } else {
      return {
        ...qrcodeResult,
        message: "扫码超时，请重试",
      };
    }
  }

  return {
    qrcodeUrl: null,
    alreadyLoggedIn: false,
    message: "未能获取二维码，请手动打开小红书网页登录",
  };
}

// ============================================================================
// 等待扫码登录
// ============================================================================

async function waitForLogin(
  targetId: string,
  profile: string | undefined,
  timeoutMs: number = 60000
): Promise<boolean> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const stateCheck = await evaluate(
      targetId,
      `() => {
        try {
          const state = window.__INITIAL_STATE__;
          if (!state?.user) return null;
          if (state.user.loggedIn.value === true) return true;
          if (state.user.loggedIn.value === false) return false;
          const userInfo = state.user.userInfo;
          const u = userInfo?._value ?? userInfo?.value ?? userInfo;
          return !!(u?.userId || u?.user_id);
        } catch { return null; }
      }`,
      profile
    );

    if (stateCheck === true) {
      return true;
    }

    await sleep(2000); // 每 2 秒检查一次
  }

  return false;
}

// ============================================================================
// 退出登录
// ============================================================================

export async function logout(profile?: string): Promise<{
  success: boolean;
  message: string;
}> {
  const { targetId } = await navigateWithWarmup(XHS_HOME, profile);
  await sleep(1500);

  // 检查是否已登录
  const loginCheck = await checkLoginStatus(profile);
  if (!loginCheck.loggedIn) {
    return {
      success: false,
      message: "未登录，无需退出",
    };
  }

  // 尝试点击用户头像/菜单打开下拉菜单
  const userMenuOpened = await openUserMenu(targetId, profile);

  if (!userMenuOpened) {
    return {
      success: false,
      message: "无法打开用户菜单，请手动退出登录",
    };
  }

  await sleep(500);

  // 查找并点击退出登录按钮
  const logoutBtnRef = await findLogoutButton(targetId, profile);
  if (!logoutBtnRef) {
    return {
      success: false,
      message: "未找到退出登录按钮",
    };
  }

  await act({ kind: "click", ref: logoutBtnRef, targetId }, profile);
  await sleep(1000);

  // 确认退出（如果有确认弹窗）
  const confirmLogout = await findConfirmLogoutButton(targetId, profile);
  if (confirmLogout) {
    await act({ kind: "click", ref: confirmLogout, targetId }, profile);
    await sleep(1500);
  }

  // 验证是否退出成功
  const finalCheck = await checkLoginStatus(profile);
  if (!finalCheck.loggedIn) {
    return {
      success: true,
      message: "退出登录成功",
    };
  }

  return {
    success: false,
    message: "退出登录失败",
  };
}

// ============================================================================
// 内部辅助
// ============================================================================

async function openUserMenu(targetId: string, profile?: string): Promise<boolean> {
  // 尝试点击用户头像
  const snap = await snapshot(targetId, { format: "aria", profile });
  if (!snap.nodes) return false;

  // 查找用户头像或用户名/个人主页链接
  const userNode = snap.nodes.find(
    (n) =>
      (n.role === "button" || n.role === "link") &&
      (n.name.includes("个人主页") ||
        n.name.includes("我的主页") ||
        n.name.includes("头像") ||
        n.name.includes("用户"))
  );

  if (userNode) {
    await act({ kind: "click", ref: userNode.ref, targetId }, profile);
    await sleep(800);
    return true;
  }

  // 尝试直接点击页面上的头像元素
  const hasAvatar = await evaluate(
    targetId,
    `() => {
      const avatar = document.querySelector('.user-info, .user-avatar, [class*="avatar"], [class*="user-info"]');
      if (avatar) {
        avatar.click();
        return true;
      }
      return false;
    }`,
    profile,
  );

  return hasAvatar === true;
}

async function findLogoutButton(targetId: string, profile?: string): Promise<string | null> {
  const snap = await snapshot(targetId, { format: "aria", profile });
  if (!snap.nodes) return null;

  // 查找退出登录按钮
  const logoutNode = snap.nodes.find(
    (n) =>
      (n.role === "button" || n.role === "menuitem") &&
      (n.name.includes("退出登录") ||
        n.name.includes("退出") ||
        n.name.includes("sign out") ||
        n.name.includes("logout"))
  );

  return logoutNode?.ref ?? null;
}

async function findConfirmLogoutButton(targetId: string, profile?: string): Promise<string | null> {
  const snap = await snapshot(targetId, { format: "aria", profile });
  if (!snap.nodes) return null;

  // 查找确认退出按钮
  const confirmNode = snap.nodes.find(
    (n) =>
      n.role === "button" &&
      (n.name.includes("确认") ||
        n.name.includes("确定") ||
        n.name.includes("退出"))
  );

  return confirmNode?.ref ?? null;
}

async function findLoginButton(targetId: string, profile?: string): Promise<string | null> {
  const snap = await snapshot(targetId, { format: "aria", profile });
  if (!snap.nodes) return null;

  const loginNode = snap.nodes.find(
    (n) =>
      (n.role === "button" || n.role === "link") &&
      (n.name.includes("登录") ||
        n.name.includes("注册") ||
        n.name.toLowerCase().includes("sign in")),
  );
  return loginNode?.ref ?? null;
}
