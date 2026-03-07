/**
 * browser.ts - 使用 Playwright 控制浏览器
 *
 * 替代原有的 OpenClaw Gateway HTTP API 调用，
 * 直接使用 Playwright API 控制 Chromium 浏览器。
 */

import { chromium, type Browser, type Page, type BrowserContext, type BrowserContext as PersistentContext } from "playwright";
import * as fs from "fs/promises";
import * as path from "path";
import { getBrowserConfig, getUserDataDir, isHeadless } from "./config.js";

const XHS_HOME = "https://www.xiaohongshu.com";

// ============================================================================
// 默认路径
// ============================================================================

const DEFAULT_DATA_DIR = path.join(process.cwd(), ".auto-rednote", "browser-data");
const DEFAULT_COOKIES_PATH = path.join(process.cwd(), ".auto-rednote", "cookies.json");
const DEFAULT_STATE_PATH = path.join(process.cwd(), ".auto-rednote", "storage-state.json");

export function getDefaultDataDir(): string {
  return DEFAULT_DATA_DIR;
}

export function getDefaultCookiePath(): string {
  return DEFAULT_COOKIES_PATH;
}

export function getDefaultStatePath(): string {
  return DEFAULT_STATE_PATH;
}

// ============================================================================
// 全局浏览器实例（单例模式）
// ============================================================================

let _browser: Browser | null = null;
let _context: BrowserContext | null = null;
let _page: Page | null = null;

export interface BrowserOptions {
  headless?: boolean;
  userDataDir?: string;
  viewport?: { width: number; height: number };
  persistCookies?: boolean;
}

const DEFAULT_VIEWPORT = { width: 1280, height: 900 };

// ============================================================================
// 浏览器初始化
// ============================================================================

// 持久化上下文（当使用 userDataDir 时）
let _persistentContext: BrowserContext | null = null;

export async function createBrowser(options?: BrowserOptions): Promise<Browser> {
  if (_browser && _browser.isConnected()) {
    return _browser;
  }

  // 合并配置：从 config.json 和 options 中获取配置
  // options 优先级最高，默认使用当前目录下的 browser-data
  const config = await getBrowserConfig();
  const userDataDir = options?.userDataDir ?? config.userDataDir ?? DEFAULT_DATA_DIR;
  const headless = options?.headless ?? config.headless ?? (await isHeadless());

  const launchOptions: any = {
    headless,
    args: ["--disable-blink-features=AutomationControlled"],
  };

  // 使用 launchPersistentContext 持久化保存 cookies、localStorage、sessionStorage
  _persistentContext = await chromium.launchPersistentContext(userDataDir, launchOptions);
  _browser = _persistentContext.browser();

  return _browser;
}

export async function createContext(options?: BrowserOptions): Promise<BrowserContext> {
  const config = await getBrowserConfig();
  const userDataDir = options?.userDataDir ?? config.userDataDir ?? DEFAULT_DATA_DIR;

  // 使用持久化上下文
  if (_persistentContext) {
    return _persistentContext;
  }

  const browser = await createBrowser(options);
  return browser.contexts()[0];
}

export async function getPage(): Promise<Page> {
  const context = await createContext();

  if (!_page || !_page.isClosed()) {
    _page = await context.newPage();
  }

  return _page;
}

export async function closeBrowser(): Promise<void> {
  if (_page) {
    await _page.close().catch(() => {});
    _page = null;
  }
  if (_context) {
    await _context.close().catch(() => {});
    _context = null;
  }
  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
  }
}

// ============================================================================
// Cookie 和存储状态管理
// ============================================================================

/**
 * 导出 cookies 到文件
 */
export async function exportCookies(customPath?: string): Promise<string> {
  const context = await createContext();
  const cookies = await context.cookies();
  const cookiePath = customPath ?? getDefaultCookiePath();

  // 确保目录存在
  await fs.mkdir(path.dirname(cookiePath), { recursive: true });
  await fs.writeFile(cookiePath, JSON.stringify(cookies, null, 2));

  return cookiePath;
}

/**
 * 从文件导入 cookies
 */
export async function importCookies(customPath?: string): Promise<void> {
  const context = await createContext();
  const cookiePath = customPath ?? getDefaultCookiePath();

  const content = await fs.readFile(cookiePath, "utf-8");
  const cookies = JSON.parse(content);
  await context.addCookies(cookies);
}

/**
 * 导出完整的存储状态（cookies + localStorage + sessionStorage）
 */
export async function exportStorageState(customPath?: string): Promise<string> {
  const context = await createContext();
  const statePath = customPath ?? getDefaultStatePath();

  // 确保目录存在
  await fs.mkdir(path.dirname(statePath), { recursive: true });

  const storageState = await context.storageState();
  await fs.writeFile(statePath, JSON.stringify(storageState));

  return statePath;
}

/**
 * 从文件导入存储状态
 */
export async function importStorageState(customPath?: string): Promise<void> {
  const browser = await createBrowser();
  const statePath = customPath ?? getDefaultStatePath();

  // 关闭现有上下文
  if (_context) {
    await _context.close().catch(() => {});
    _context = null;
  }

  // 使用 storageState 创建新上下文
  _context = await browser.newContext({
    viewport: DEFAULT_VIEWPORT,
    storageState: statePath,
  });
}

/**
 * 清除所有存储状态（cookies + localStorage + sessionStorage）
 */
export async function clearStorage(): Promise<void> {
  // 关闭现有 context 和 page
  if (_page) {
    await _page.close().catch(() => {});
    _page = null;
  }

  if (_context) {
    await _context.close().catch(() => {});
    _context = null;
  }

  if (_persistentContext) {
    await _persistentContext.close().catch(() => {});
    _persistentContext = null;
  }

  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
  }

  // 删除存储目录
  await fs.rm(path.join(process.cwd(), ".auto-rednote"), { force: true, recursive: true }).catch(() => {});
}

/**
 * 获取当前登录状态
 */
export async function isLoggedIn(): Promise<boolean> {
  const context = await createContext();
  const cookies = await context.cookies();

  // 检查是否有小红书的登录 cookie
  const xhsCookies = cookies.filter(
    (c) => c.domain.includes("xiaohongshu.com") || c.domain.includes("xhs.cn")
  );

  return xhsCookies.length > 0;
}

// ============================================================================
// 标签页管理
// ============================================================================

export async function getTabs(_profile?: string): Promise<Array<{ targetId: string; url: string; title?: string }>> {
  const context = await createContext();
  const pages = context.pages();

  const tabs = await Promise.all(
    pages.map(async (p, i) => ({
      targetId: String(i),
      url: p.url(),
      title: await p.title(),
    }))
  );
  return tabs;
}

export async function openTab(url: string, _profile?: string): Promise<{ targetId: string; url: string }> {
  const context = await createContext();
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded" });

  const pages = context.pages();
  const targetId = String(pages.indexOf(page));

  return { targetId, url: page.url() };
}

export async function closeTab(targetId: string, _profile?: string): Promise<void> {
  const context = await createContext();
  const pages = context.pages();
  const index = parseInt(targetId, 10);

  if (pages[index]) {
    await pages[index].close();
  }
}

// ============================================================================
// 页面操作
// ============================================================================

export async function navigate(targetId: string, url: string, _profile?: string): Promise<{ targetId: string; url: string }> {
  const page = await getPageById(targetId);
  await page.goto(url, { waitUntil: "load", timeout: 20000 });
  return { targetId, url: page.url() };
}

export async function getPageById(targetId: string): Promise<Page> {
  const context = await createContext();
  const pages = context.pages();
  const index = parseInt(targetId, 10);

  if (pages[index]) {
    return pages[index];
  }

  // 如果没有指定页面，返回当前活动页面
  return getPage();
}

// ============================================================================
// 页面快照
// ============================================================================

export interface SnapshotNode {
  ref: string;
  role: string;
  name: string;
  value?: string;
}

export interface SnapshotResult {
  nodes?: SnapshotNode[];
  content?: string;
}

export interface SnapshotOptions {
  format?: "ai" | "aria";
  selector?: string;
  profile?: string;
}

export async function takeSnapshot(targetId: string, _profile?: string): Promise<SnapshotResult> {
  return snapshot(targetId, { profile: _profile });
}

export async function snapshot(
  targetId: string,
  opts?: SnapshotOptions,
): Promise<SnapshotResult> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _format = opts?.format ?? "aria";
  const page = await getPageById(targetId);

  // 使用 Playwright 的 evaluate 获取 DOM 快照
  const domSnapshot = await page.evaluate(() => {
    function getSnapshot(el: Element | Document, depth: number = 0): any[] {
      if (depth > 20) return []; // 限制深度

      const nodes: any[] = [];
      const children = Array.from(el.children);

      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (!child) continue;

        const role = child.getAttribute('role') || child.tagName.toLowerCase();
        const text = child.textContent?.trim().slice(0, 100) || '';
        const id = `ref_${depth}_${i}`;

        nodes.push({
          ref: id,
          role,
          name: text,
          value: (child as HTMLInputElement).value,
        });

        // 递归处理子元素
        const childNodes = getSnapshot(child, depth + 1);
        nodes.push(...childNodes);
      }

      return nodes;
    }

    return getSnapshot(document.body);
  });

  return {
    nodes: domSnapshot,
    content: JSON.stringify(domSnapshot),
  };
}

// ============================================================================
// 页面操作：点击、输入等
// ============================================================================

export async function act(
  req: {
    kind: "click";
    targetId?: string;
    ref?: string;
    selector?: string;
    doubleClick?: boolean;
  } | {
    kind: "type";
    targetId?: string;
    ref?: string;
    selector?: string;
    text: string;
    submit?: boolean;
  } | {
    kind: "press";
    targetId?: string;
    key: string;
  } | {
    kind: "hover";
    targetId?: string;
    ref?: string;
    selector?: string;
  } | {
    kind: "scrollIntoView";
    targetId?: string;
    ref?: string;
    selector?: string;
  } | {
    kind: "fill";
    targetId?: string;
    fields: Array<{ ref?: string; selector?: string; type: string; value?: string | number | boolean }>;
  } | {
    kind: "wait";
    targetId?: string;
    timeMs?: number;
    text?: string;
    textGone?: string;
    selector?: string;
    url?: string;
    loadState?: "load" | "domcontentloaded" | "networkidle";
  } | {
    kind: "evaluate";
    targetId?: string;
    fn: string;
  } | {
    kind: "close";
    targetId?: string;
  },
  _profile?: string,
): Promise<{ ok?: boolean; result?: unknown }> {
  const page = req.targetId ? await getPageById(req.targetId) : await getPage();

  switch (req.kind) {
    case "click": {
      const element = req.selector
        ? await page.locator(req.selector).first()
        : await findElementByRef(req.ref || "");
      if (req.doubleClick) {
        await element.dblclick();
      } else {
        await element.click();
      }
      return { ok: true };
    }

    case "type": {
      const element = req.selector
        ? await page.locator(req.selector).first()
        : await findElementByRef(req.ref || "");
      await element.fill(req.text);
      if (req.submit) {
        await element.press("Enter");
      }
      return { ok: true };
    }

    case "press": {
      await page.keyboard.press(req.key);
      return { ok: true };
    }

    case "hover": {
      const element = req.selector
        ? await page.locator(req.selector).first()
        : await findElementByRef(req.ref || "");
      await element.hover();
      return { ok: true };
    }

    case "scrollIntoView": {
      const element = req.selector
        ? await page.locator(req.selector).first()
        : await findElementByRef(req.ref || "");
      await element.scrollIntoViewIfNeeded();
      return { ok: true };
    }

    case "fill": {
      for (const field of req.fields) {
        const element = field.selector
          ? await page.locator(field.selector).first()
          : await findElementByRef(field.ref || "");
        if (field.value !== undefined) {
          await element.fill(String(field.value));
        }
      }
      return { ok: true };
    }

    case "wait": {
      if (req.timeMs) {
        await page.waitForTimeout(req.timeMs);
      } else if (req.selector) {
        await page.waitForSelector(req.selector, { timeout: req.timeMs ? req.timeMs : 10000 });
      } else if (req.text) {
        await page.waitForSelector(`text=${req.text}`, { timeout: req.timeMs ? req.timeMs : 10000 });
      } else if (req.url) {
        await page.waitForURL(req.url, { timeout: req.timeMs ? req.timeMs : 10000 });
      } else if (req.loadState) {
        await page.waitForLoadState(req.loadState);
      }
      return { ok: true };
    }

    case "evaluate": {
      const result = await page.evaluate(`(${req.fn})()`);
      return { ok: true, result };
    }

    case "close": {
      await page.close();
      return { ok: true };
    }

    default:
      return { ok: false };
  }
}

// 辅助函数：根据 ref 查找元素（简化版，实际需要维护 ref 到元素的映射）
async function findElementByRef(ref: string): Promise<any> {
  const page = await getPage();

  // Playwright 的 accessibility.snapshot 返回的节点需要通过 DOM 查询
  // 这里简化处理，实际需要更复杂的映射逻辑
  // 暂时返回 page.locator('body') 作为回退
  return page.locator("body").first();
}

// ============================================================================
// 高级封装
// ============================================================================

export async function evaluate(targetId: string, fn: string): Promise<unknown> {
  const page = await getPageById(targetId);
  return page.evaluate(`(${fn})()`);
}

export async function waitForSelector(
  targetId: string,
  selector: string,
  timeoutMs = 15000,
  _profile?: string,
): Promise<void> {
  const page = await getPageById(targetId);
  await page.waitForSelector(selector, { timeout: timeoutMs });
}

export async function waitForLoad(
  targetId: string,
  timeoutMs = 30000,
  _profile?: string,
): Promise<void> {
  const page = await getPageById(targetId);
  await page.waitForLoadState("load", { timeout: timeoutMs });
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// 人类行为模拟工具
// ============================================================================

export function randomDelay(min = 3000, max = 8000): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function smartScroll(
  targetId: string,
  deltaY?: number,
  _profile?: string,
): Promise<void> {
  const page = await getPageById(targetId);
  const dy = deltaY ?? 600;

  await page.evaluate((y) => {
    const containers = [".note-scroller", ".interaction-container", "#noteContainer"];
    let scrolled = false;
    for (const sel of containers) {
      const el = document.querySelector(sel);
      if (el && el.scrollHeight > el.clientHeight) {
        el.dispatchEvent(new WheelEvent("wheel", {
          deltaY: y,
          bubbles: true,
          cancelable: true,
        }));
        el.scrollBy({ top: y, behavior: "smooth" });
        scrolled = true;
        break;
      }
    }
    if (!scrolled) {
      window.scrollBy(0, y);
    }
  }, dy);
}

export async function humanWarmup(
  targetId: string,
  _profile?: string,
): Promise<void> {
  const scrollCount = Math.floor(Math.random() * 2) + 1;
  for (let i = 0; i < scrollCount; i++) {
    const dy = Math.floor(Math.random() * 300 + 100);
    await smartScroll(targetId, dy);
    await sleep(randomDelay(500, 1500));
  }
}

// ============================================================================
// 导航保护
// ============================================================================

export async function installNavigationGuard(targetId: string, _profile?: string): Promise<void> {
  const page = await getPageById(targetId);

  await page.evaluate(() => {
    if ((window as any).__oc_nav_guard) return;
    (window as any).__oc_nav_guard = true;

    document.addEventListener("click", (e) => {
      const target = e.target as Element;
      const a = target.closest ? target.closest("a") : null;
      if (
        a &&
        a.href &&
        !a.href.includes("creator.xiaohongshu.com") &&
        a.href !== "#" &&
        !a.href.startsWith("javascript:")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    const origOpen = window.open;
    window.open = function (...args: any[]) {
      const url = String(args[0] || "");
      if (url && !url.includes("creator.xiaohongshu.com")) return null;
      return origOpen.apply(this, args);
    };
  });
}

// ============================================================================
// SPA 导航
// ============================================================================

export async function getOrCreateXhsTab(_profile?: string): Promise<string> {
  const tabs = await getTabs();
  const existing = tabs.find((t) => t.url.includes("xiaohongshu.com"));

  if (existing) return existing.targetId;

  const tab = await openTab(XHS_HOME);
  await waitForLoad(tab.targetId, 20000);
  await sleep(500);
  await installNavigationGuard(tab.targetId);
  return tab.targetId;
}

export async function navigateWithWarmup(
  url: string,
  _profile?: string,
): Promise<{ targetId: string }> {
  const tabs = await getTabs();
  const pageTabs = tabs.filter((t) => t.url.includes("xiaohongshu.com"));

  // 清理空白标签页
  const blankTabs = tabs.filter((t) => t.url === "about:blank");
  for (const bt of blankTabs) {
    await closeTab(bt.targetId).catch(() => null);
  }

  let targetId: string;

  if (pageTabs.length > 0) {
    targetId = pageTabs[0]!.targetId;
    // 关闭其他标签页
    for (let i = 1; i < pageTabs.length; i++) {
      await closeTab(pageTabs[i]!.targetId).catch(() => null);
    }
  } else {
    const tab = await openTab("about:blank");
    targetId = tab.targetId;
  }

  await navigate(targetId, url).catch(() => null);
  await sleep(randomDelay(2000, 4000));

  // 验证导航是否成功
  const currentUrl = await evaluate(targetId, "() => window.location.href").catch(() => "");
  const urlHost = new URL(url).hostname;

  if (!String(currentUrl).includes(urlHost)) {
    await navigate(targetId, url).catch(() => null);
    await sleep(randomDelay(2000, 4000));
  }

  await humanWarmup(targetId).catch(() => {});
  await installNavigationGuard(targetId);

  return { targetId };
}

// ============================================================================
// 提取 window.__INITIAL_STATE__
// ============================================================================

export async function extractInitialState(
  targetId: string,
  path: string,
  _profile?: string,
): Promise<unknown> {
  const fn = `() => {
    try {
      function unwrap(obj, depth) {
        if (depth > 8 || obj == null || typeof obj !== 'object') return obj;
        var v = obj._value !== undefined ? obj._value : (obj.value !== undefined && !Array.isArray(obj) && typeof obj.value !== 'string' ? obj.value : obj);
        if (v !== obj) return unwrap(v, depth + 1);
        if (Array.isArray(v)) return v.map(function(item) { return unwrap(item, depth + 1); });
        var result = {};
        var keys = Object.keys(v);
        for (var i = 0; i < keys.length; i++) {
          result[keys[i]] = unwrap(v[keys[i]], depth + 1);
        }
        return result;
      }
      const state = window.__INITIAL_STATE__;
      if (!state) return null;
      const parts = ${JSON.stringify(path)}.split('.');
      let cur = state;
      for (const p of parts) {
        if (cur == null) return null;
        cur = cur[p];
      }
      if (cur == null) return null;
      return JSON.stringify(unwrap(cur, 0));
    } catch (e) {
      return null;
    }
  }`;

  const result = await evaluate(targetId, fn);
  if (typeof result !== "string" || !result) return null;

  try {
    return JSON.parse(result);
  } catch {
    return null;
  }
}

export async function waitForInitialState(
  targetId: string,
  path: string,
  timeoutMs = 10000,
  _profile?: string,
): Promise<unknown> {
  const fn = `() => {
    try {
      function unwrapCheck(obj, depth) {
        if (depth > 8 || obj == null || typeof obj !== 'object') return obj;
        if (obj._value !== undefined) return unwrapCheck(obj._value, depth + 1);
        if (obj.value !== undefined && !Array.isArray(obj) && typeof obj.value !== 'string') return unwrapCheck(obj.value, depth + 1);
        return obj;
      }
      const state = window.__INITIAL_STATE__;
      if (!state) return false;
      const parts = ${JSON.stringify(path)}.split('.');
      let cur = state;
      for (const p of parts) {
        if (cur == null) return false;
        cur = cur[p];
      }
      const val = unwrapCheck(cur, 0);
      return val != null && (Array.isArray(val) ? val.length > 0 : true);
    } catch {
      return false;
    }
  }`;

  const page = await getPageById(targetId);
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const hasValue = await page.evaluate(`(${fn})()`);
    if (hasValue) {
      return extractInitialState(targetId, path);
    }
    await sleep(500);
  }

  return null;
}

// ============================================================================
// 元素查找
// ============================================================================

export async function findRef(
  targetId: string,
  matcher: (node: SnapshotNode) => boolean,
  _profile?: string,
): Promise<string | null> {
  const snap = await takeSnapshot(targetId);
  if (!snap.nodes) return null;
  const node = snap.nodes.find(matcher);
  return node?.ref ?? null;
}

export async function findRefByText(
  targetId: string,
  text: string,
  role?: string,
  _profile?: string,
): Promise<string | null> {
  return findRef(
    targetId,
    (n) => n.name.includes(text) && (role ? n.role === role : true),
  );
}

// ============================================================================
// 文件选择器
// ============================================================================

export async function armFileChooser(
  targetId: string,
  files: string[],
  _profile?: string,
): Promise<void> {
  const page = await getPageById(targetId);

  for (const file of files) {
    const input = await page.locator('input[type="file"]').first();
    await input.setInputFiles(file);
  }
}

// ============================================================================
// 网络响应拦截
// ============================================================================

export interface ResponseBodyResult {
  url: string;
  status?: number;
  body: string;
}

export async function waitForResponseBody(
  targetId: string,
  urlPattern: string,
  timeoutMs = 15000,
  _profile?: string,
): Promise<ResponseBodyResult> {
  const page = await getPageById(targetId);

  let resolveFn: (result: ResponseBodyResult) => void;
  const promise = new Promise<ResponseBodyResult>((resolve) => {
    resolveFn = resolve;
  });

  const handler = (response: any) => {
    const url = response.url();
    if (url.includes(urlPattern)) {
      response.text().then((body: string) => {
        resolveFn!({
          url: response.url(),
          status: response.status(),
          body,
        });
      });
    }
  };

  page.on("response", handler);

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Timeout")), timeoutMs),
      ),
    ]);
  } finally {
    page.off("response", handler);
  }
}

// ============================================================================
// 错误检测
// ============================================================================

export function isTabLostError(err: unknown): boolean {
  const msg = String(err).toLowerCase();
  return (
    msg.includes("tab not found") ||
    msg.includes("no attached chrome tabs") ||
    msg.includes("extension disconnected") ||
    msg.includes("browser not started") ||
    (msg.includes("can't reach") && msg.includes("browser control"))
  );
}

export async function isTabAlive(targetId: string, _profile?: string): Promise<boolean> {
  try {
    const page = await getPageById(targetId);
    return !page.isClosed();
  } catch {
    return false;
  }
}
