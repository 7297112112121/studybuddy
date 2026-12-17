#!/usr/bin/env node
// ai-state 事件流只读重放:AI/开发者读取任务状态的标准入口,不引入投影/读模型文件。
// 读取方式:fetch origin/ai-state 后按 seq 重放折叠,无任何写入。
// 用法:
//   node scripts/ai-state/replay.mjs state               # 全部任务当前状态
//   node scripts/ai-state/replay.mjs pending             # 待准入(pending)任务,按登记先后
//   node scripts/ai-state/replay.mjs ready               # 可准入队列:pending + deps 图,上游全准出才放行(含阻塞原因;无 deps 声明退化为 pending)
//   node scripts/ai-state/replay.mjs trace <task_id>     # 单任务完整状态轨迹(JSONL)
//   node scripts/ai-state/replay.mjs next-id <TYPE>      # 该类型下一个编号(重放 max+1)
//   通用: --branch ai-state --remote origin [--json] [--type <TYPE>](state/pending 按类型过滤,防一次性大规模输出)
import { execFileSync } from "node:child_process";
import {
  foldState,
  ID_PREFIXES,
  nextTaskId,
  parseEventsFile,
  pendingTasks,
  readyQueue,
  SHARD_FILE_RE,
  sortedEvents,
  traceEvents,
} from "./core.mjs";

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

function loadStream(remote, branch) {
  try {
    git(["fetch", remote, `refs/heads/${branch}`]);
  } catch {
    throw new Error(
      `远端分支 ${remote}/${branch} 不存在:先在主树执行 bash scripts/ai-state/init-orphan-branch.sh --push`,
    );
  }
  const head = git(["rev-parse", "FETCH_HEAD"]);
  const files = git(["ls-tree", "-r", "--name-only", head, "--", "events/"])
    .split("\n")
    .filter((f) => f && SHARD_FILE_RE.test(f));
  const events = [];
  for (const file of files) {
    events.push(...parseEventsFile(file, git(["show", `${head}:${file}`])));
  }
  return { head, events };
}

function main() {
  const argv = process.argv.slice(2);
  let json = false;
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") {
      json = true;
      continue;
    }
    if (a.startsWith("--")) {
      i++;
      continue;
    }
    positional.push(a);
  }
  const [command] = positional;
  const opt = (name, def) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : def;
  };
  if (!["state", "pending", "ready", "trace", "next-id"].includes(command)) {
    console.error(
      "用法:node scripts/ai-state/replay.mjs state|pending|ready|trace <task_id>|next-id <TYPE> [--json] [--type <TYPE>]",
    );
    process.exit(2);
  }
  let { events } = loadStream(
    opt("remote", "origin"),
    opt("branch", process.env.AI_STATE_BRANCH || "ai-state"),
  );
  const typeFilter = opt("type", "");
  if (typeFilter) {
    if (!ID_PREFIXES.includes(typeFilter)) {
      console.error(`非法 --type ${typeFilter}(可用:${ID_PREFIXES.join("/")})`);
      process.exit(2);
    }
    events = events.filter((e) => e.task_id.startsWith(`${typeFilter}-`));
  }
  if (command === "next-id") {
    try {
      console.log(nextTaskId(events, positional[1] ?? ""));
    } catch (e) {
      console.error(e.message);
      process.exit(2);
    }
    return;
  }
  if (command === "state") {
    const state = Object.fromEntries(
      [...foldState(events).entries()].sort(([a], [b]) => a.localeCompare(b)),
    );
    console.log(json ? JSON.stringify(state) : JSON.stringify(state, null, 2));
    return;
  }
  if (command === "pending") {
    const list = pendingTasks(events);
    if (json) console.log(JSON.stringify(list));
    else list.forEach((t) => console.log(t));
    return;
  }
  if (command === "ready") {
    const queue = readyQueue(events);
    if (json) {
      console.log(JSON.stringify(queue));
      return;
    }
    for (const q of queue) {
      if (q.blockers.length) {
        console.log(`${q.task_id}\t阻塞\t${q.blockers.join(", ")}`);
      } else if (q.deps.length) {
        console.log(
          `${q.task_id}\t可准入\tdeps ${q.deps.join(",")} 已全部准出`,
        );
      } else {
        console.log(
          `${q.task_id}\t可准入\t无 deps 声明(退化 pending,按准入依据人工核对)`,
        );
      }
    }
    return;
  }
  const taskId = positional[1];
  const trace = traceEvents(events, taskId);
  if (!trace.length) {
    console.error(`事件流中无 ${taskId} 的记录`);
    process.exit(1);
  }
  console.log(
    sortedEvents(trace)
      .map((e) => JSON.stringify(e))
      .join("\n"),
  );
}

main();
