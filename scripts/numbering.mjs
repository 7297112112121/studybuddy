#!/usr/bin/env node
// 任务取号:pm 编号域唯一真源——POST /api/sync/numbering/issue 按 typeKey
// 一号一取(事务内行锁,占用行落库)。GitHub PR 扫描与冻结基线已退役
// (2026-12-26 编号真源收敛 pm,仓库回归版本管理);pm 不可达报错停,
// 不降级不缓存——单一真源不允许旁路。

import { homedir } from "node:os";
import { join } from "node:path";
import { readFile } from "node:fs/promises";

const TASK_TYPES = Object.freeze([
  "USER",
  "ADMIN",
  "ITEM",
  "FIX",
  "REF",
  "PERF",
  "CHORE",
  "DOC",
  "SKILL",
  "CI",
  "UI",
]);

const USAGE = "用法:node scripts/numbering.mjs next-id <TYPE>";

/** CLI 配置(~/.studybuddy/.pm/config.json,与 pm CLI 同源,serverUrl+token)。 */
async function loadCliConfig() {
  const file = join(homedir(), ".studybuddy", ".pm", "config.json");
  let raw;
  try {
    raw = await readFile(file, "utf8");
  } catch {
    throw new Error(
      "pm CLI 配置缺失(~/.studybuddy/.pm/config.json):先经 pm cli config --server-url <地址> --token <令牌> 初始化",
    );
  }
  const parsed = JSON.parse(raw);
  if (
    typeof parsed?.serverUrl !== "string" ||
    parsed.serverUrl.length === 0 ||
    typeof parsed?.token !== "string" ||
    parsed.token.length === 0
  ) {
    throw new Error(
      "pm CLI 配置不齐(缺 serverUrl 或 token):经 pm cli config 重新写入",
    );
  }
  return parsed;
}

/** 取号:POST issue 按 typeKey 一号一取;信封形 {ok,data}/{ok,error} 判别。 */
async function issueFromPm(configPromise, type) {
  const config = await configPromise;
  const url = `${config.serverUrl.replace(/\/+$/, "")}/api/sync/numbering/issue`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.token}`,
    },
    body: JSON.stringify({ typeKey: type }),
  });
  const body = await response.json();
  if (!body.ok) {
    if (body.error === "NOT_FOUND") {
      throw new Error(
        `编号类型 ${type} 不存在或已软删:先在 pm 管理页或 MCP 建类型`,
      );
    }
    if (body.error === "UNAUTHORIZED") {
      throw new Error("pm 令牌无效:经 pm cli config 重写 token");
    }
    throw new Error(`pm 取号失败(${body.error})`);
  }
  return body.data.number;
}

function nextId(rawType) {
  const type = String(rawType ?? "")
    .trim()
    .toUpperCase();
  if (!TASK_TYPES.includes(type)) {
    throw new Error(
      `任务编号须形如 TYPE-N(可选类型:${TASK_TYPES.join("/")}),实际:${rawType || "<空>"}`,
    );
  }
  return issueFromPm(loadCliConfig(), type);
}

const [command, rawType, ...rest] = process.argv.slice(2);
if (command !== "next-id" || !rawType || rest.length > 0) {
  process.stderr.write(`${USAGE}\n`);
  process.exitCode = 1;
} else {
  nextId(rawType)
    .then((number) =>
      process.stdout.write(`${rawType.toUpperCase()}-${number}\n`),
    )
    .catch((error) => {
      process.stderr.write(
        `${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exitCode = 1;
    });
}
