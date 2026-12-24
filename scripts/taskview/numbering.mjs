#!/usr/bin/env node
// TaskView 任务取号:结合 TaskView 现有任务与旧 ai-state 冻结编号基线计算下一个 TYPE-N。
// TaskView 不可达时回退扫描 GitHub PR(CHORE-23 批准的降级方案),编号算法与基线不变。

import { execFileSync } from "node:child_process";
import fs from "node:fs";

import { computeNextId, TASK_TYPES } from "./core.mjs";
import { createContext, listManagedTasks } from "./service.mjs";

const USAGE = "用法:node scripts/taskview/numbering.mjs next-id <TYPE>";

function readBaseline() {
  const file = new URL("./numbering-baseline.json", import.meta.url);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return parsed?.max ?? {};
}

function isTaskViewUnreachable(error) {
  return String(error?.message ?? "").includes("无法连接 TaskView");
}

// 回退真源:GitHub PR 标题与分支名(chore(CHORE-22): xxx / chore/CHORE-22-slug)。
function scanGitHubManagedTasks() {
  const pattern = new RegExp(`(${TASK_TYPES.join("|")})-([1-9][0-9]*)`);
  const raw = execFileSync(
    "gh",
    [
      "pr",
      "list",
      "--state",
      "all",
      "--limit",
      "500",
      "--json",
      "number,title,headRefName",
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const tasks = [];
  for (const pr of JSON.parse(raw)) {
    const match =
      pattern.exec(String(pr.title ?? "")) ??
      pattern.exec(String(pr.headRefName ?? ""));
    if (match) tasks.push(`[${match[1]}-${match[2]}] pr#${pr.number}`);
  }
  return tasks;
}

async function main() {
  const [command, rawType, ...rest] = process.argv.slice(2);
  if (command !== "next-id" || !rawType || rest.length > 0) {
    throw new Error(USAGE);
  }
  let managed;
  try {
    const ctx = await createContext();
    managed = await listManagedTasks(ctx);
  } catch (error) {
    if (!isTaskViewUnreachable(error)) throw error;
    process.stderr.write("警告:TaskView 不可达,取号回退:GitHub PR 扫描\n");
    managed = scanGitHubManagedTasks();
  }
  const nextId = computeNextId(rawType, managed, readBaseline());
  process.stdout.write(`${nextId}\n`);
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
