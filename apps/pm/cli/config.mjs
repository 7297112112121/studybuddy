/**
 * PM CLI 配置(ITEM-3,D-05):全局配置唯一落点 ~/.studybuddy/.pm/config.json,
 * 与仓库基线状态(.pm/state.json)分离;服务地址+token 两项。
 */
import { homedir } from "node:os";
import { join } from "node:path";

export const CONFIG_PATH = join(homedir(), ".studybuddy", ".pm", "config.json");

/** @typedef {{ serverUrl: string, token: string }} CliConfig */

/**
 * 读取配置;文件缺失或字段不齐返回 null——引导归 guide(BR-03),
 * 本函数不抛配置缺失错误。@returns {Promise<CliConfig | null>}
 */
export async function loadConfig() {
  // TODO(ITEM-3): 读 CONFIG_PATH,JSON 解析失败/字段不齐同归 null
  throw new Error("NOT_IMPLEMENTED: loadConfig");
}

/** 写入配置(config 初始化/更新令牌用;目录不存在先建)。 */
export async function saveConfig(config) {
  void config;
  // TODO(ITEM-3): mkdir -p ~/.studybuddy/.pm + 写 config.json
  throw new Error("NOT_IMPLEMENTED: saveConfig");
}
