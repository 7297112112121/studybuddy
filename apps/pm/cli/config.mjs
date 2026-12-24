/**
 * PM CLI 配置(ITEM-3,D-05):全局配置唯一落点 ~/.studybuddy/.pm/config.json,
 * 与仓库基线状态(.pm/state.json)分离;服务地址+token 两项。
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const CONFIG_PATH = join(homedir(), ".studybuddy", ".pm", "config.json");

/** @typedef {{ serverUrl: string, token: string }} CliConfig */

/**
 * 读取配置;文件缺失、解析失败或字段不齐返回 null——引导归 guide(BR-03),
 * 本函数不抛配置缺失错误。@returns {Promise<CliConfig | null>}
 */
export async function loadConfig() {
  let raw;
  try {
    raw = await readFile(CONFIG_PATH, "utf8");
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.serverUrl === "string" &&
      parsed.serverUrl.length > 0 &&
      typeof parsed?.token === "string" &&
      parsed.token.length > 0
    ) {
      return { serverUrl: parsed.serverUrl, token: parsed.token };
    }
  } catch {
    // 解析失败同归 null,走引导
  }
  return null;
}

/** 写入配置(config 初始化/更新令牌用;目录不存在先建)。 */
export async function saveConfig(config) {
  await mkdir(dirname(CONFIG_PATH), { recursive: true });
  await writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}
