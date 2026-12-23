#!/usr/bin/env node
// TaskView 任务取号:结合 TaskView 现有任务与旧 ai-state 冻结编号基线计算下一个 TYPE-N。

import fs from "node:fs";
import { computeNextId } from "./core.mjs";
import { createContext, listManagedTasks } from "./service.mjs";

const USAGE = "用法:node scripts/taskview/numbering.mjs next-id <TYPE>";

function readBaseline() {
  const file = new URL("./numbering-baseline.json", import.meta.url);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return parsed?.max ?? {};
}

async function main() {
  const [command, rawType, ...rest] = process.argv.slice(2);
  if (command !== "next-id" || !rawType || rest.length > 0) {
    throw new Error(USAGE);
  }
  const ctx = await createContext();
  const managed = await listManagedTasks(ctx);
  const nextId = computeNextId(rawType, managed, readBaseline());
  process.stdout.write(`${nextId}\n`);
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
