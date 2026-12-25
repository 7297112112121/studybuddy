#!/usr/bin/env node
// 任务取号:GitHub PR 扫描(标题/分支名)+ 冻结编号基线取 max+1。
// 前身为 TaskView 取号件——TaskView 服务删除后(2026-12-25)独立化,
// 原"TaskView 不可达回退 GitHub PR 扫描"的降级路径即唯一路径,算法不变。

import { execFileSync } from "node:child_process";
import fs from "node:fs";

const TASK_TYPES = Object.freeze([
  "AXY",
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

function readBaseline() {
  const file = new URL("./numbering-baseline.json", import.meta.url);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return parsed?.max ?? {};
}

function scanGitHubMaxNumbers() {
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
  const max = {};
  for (const pr of JSON.parse(raw)) {
    const match =
      pattern.exec(String(pr.title ?? "")) ??
      pattern.exec(String(pr.headRefName ?? ""));
    if (match) {
      const value = Number(match[2]);
      if (!max[match[1]] || value > max[match[1]]) {
        max[match[1]] = value;
      }
    }
  }
  return max;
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
  const baseline = readBaseline();
  const scanned = scanGitHubMaxNumbers();
  const current = Math.max(baseline[type] ?? 0, scanned[type] ?? 0);
  return `${type}-${current + 1}`;
}

const [command, rawType, ...rest] = process.argv.slice(2);
if (command !== "next-id" || !rawType || rest.length > 0) {
  process.stderr.write(`${USAGE}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${nextId(rawType)}\n`);
}
