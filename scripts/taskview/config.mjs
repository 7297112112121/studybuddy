// TaskView 本机配置加载:环境变量优先,其次读取用户主目录未入库配置文件。
// token 只驻留内存,任何错误信息都不得输出 token 值。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function parseEnvContent(content) {
  const result = {};
  for (const rawLine of String(content ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(
      line,
    );
    if (!match) continue;
    let value = match[2].trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    result[match[1]] = value;
  }
  return result;
}

export function findDefaultEnvFiles(home = os.homedir()) {
  return [
    path.join(home, ".studybuddy", "taskview.env"),
    path.join(home, ".studdybuddy", "taskview.env"),
  ];
}

export function loadTaskViewConfig(options = {}) {
  const env = options.env ?? process.env;
  const home = options.home ?? os.homedir();
  const values = { ...env };
  let envFile = null;

  const needFile = !values.TASKVIEW_URL || !values.TASKVIEW_API_TOKEN;
  if (needFile) {
    const candidates = [];
    if (values.TASKVIEW_ENV_FILE) candidates.push(values.TASKVIEW_ENV_FILE);
    candidates.push(...findDefaultEnvFiles(home));
    for (const file of candidates) {
      if (!fs.existsSync(file)) continue;
      const parsed = parseEnvContent(fs.readFileSync(file, "utf8"));
      for (const [key, value] of Object.entries(parsed)) {
        if (values[key] === undefined || values[key] === "")
          values[key] = value;
      }
      envFile = file;
      break;
    }
  }

  const url = String(values.TASKVIEW_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const token = String(values.TASKVIEW_API_TOKEN ?? "").trim();
  if (!url || !token) {
    throw new Error(
      "TaskView 配置缺失:请设置 TASKVIEW_URL 与 TASKVIEW_API_TOKEN，或在本机 ~/.studybuddy/taskview.env 配置(勿写入仓库)",
    );
  }
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(`TASKVIEW_URL 非法(须为 http/https 地址):${url}`);
  }

  let goalId = null;
  if (
    values.TASKVIEW_GOAL_ID !== undefined &&
    String(values.TASKVIEW_GOAL_ID).trim() !== ""
  ) {
    goalId = Number(values.TASKVIEW_GOAL_ID);
    if (!Number.isInteger(goalId) || goalId <= 0) {
      throw new Error(`TASKVIEW_GOAL_ID 非法:${values.TASKVIEW_GOAL_ID}`);
    }
  }

  return {
    url,
    token,
    envFile,
    goalId,
    goalName:
      String(values.TASKVIEW_GOAL_NAME ?? "studdy_buddy").trim() ||
      "studdy_buddy",
    statusNames: {
      pending: String(values.TASKVIEW_STATUS_PENDING ?? "TODO").trim(),
      admitted: String(values.TASKVIEW_STATUS_ADMITTED ?? "In Progress").trim(),
      exited: String(values.TASKVIEW_STATUS_EXITED ?? "Done").trim(),
    },
    tagPrefix: String(values.TASKVIEW_TAG_PREFIX ?? "type:").trim() || "type:",
  };
}
