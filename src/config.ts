/**
 * config.ts - 配置文件加载
 *
 * 支持从 ~/.auto-rednote/config.json 加载配置
 */

import * as fs from "fs/promises";
import * as path from "path";
import { homedir } from "os";

export interface BrowserConfig {
  userDataDir?: string;
  headless?: boolean;
  persistCookies?: boolean;
}

export interface Config {
  browser?: BrowserConfig;
}

const DEFAULT_CONFIG_PATH = path.join(homedir(), ".auto-rednote", "config.json");

let _config: Config | null = null;

/**
 * 获取配置路径
 */
export function getConfigPath(): string {
  return DEFAULT_CONFIG_PATH;
}

/**
 * 加载配置文件
 */
export async function loadConfig(): Promise<Config> {
  if (_config) {
    return _config;
  }

  try {
    const configPath = DEFAULT_CONFIG_PATH;
    const content = await fs.readFile(configPath, "utf-8");
    _config = JSON.parse(content);
  } catch {
    // 配置文件不存在，使用默认配置
    _config = {};
  }

  return _config!;
}

/**
 * 获取浏览器配置
 */
export async function getBrowserConfig(): Promise<BrowserConfig> {
  const config = await loadConfig();
  return config.browser ?? {};
}

/**
 * 获取用户数据目录
 */
export async function getUserDataDir(): Promise<string | undefined> {
  const browserConfig = await getBrowserConfig();
  return browserConfig.userDataDir;
}

/**
 * 是否使用无头模式
 */
export async function isHeadless(): Promise<boolean> {
  const browserConfig = await getBrowserConfig();
  return browserConfig.headless ?? false;
}

/**
 * 是否持久化 cookies
 */
export async function isPersistCookies(): Promise<boolean> {
  const browserConfig = await getBrowserConfig();
  return browserConfig.persistCookies ?? true;
}

/**
 * 保存配置到文件
 */
export async function saveConfig(config: Config): Promise<void> {
  const configPath = DEFAULT_CONFIG_PATH;
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  await fs.writeFile(configPath, JSON.stringify(config, null, 2));
  _config = config;
}

/**
 * 更新浏览器配置
 */
export async function updateBrowserConfig(browserConfig: BrowserConfig): Promise<void> {
  const config = await loadConfig();
  config.browser = { ...config.browser, ...browserConfig };
  await saveConfig(config);
}

/**
 * 清除缓存的配置
 */
export function clearConfigCache(): void {
  _config = null;
}
