#!/usr/bin/env node
// TaskView 任务只读查询:state / pending / ready / trace / status。

import { parseOptions } from "./args.mjs";
import { parseAuditLines, parseTaskId, validateType } from "./core.mjs";
import {
  createContext,
  findManagedTask,
  getTaskStatus,
  listManagedTasks,
  summarizeDependencies,
  taskState,
} from "./service.mjs";

const USAGE =
  "用法:node scripts/taskview/query.mjs state|pending|ready|status <TYPE-N>|trace <TYPE-N> [--type <TYPE>] [--json]";

function filterByType(items, rawType) {
  if (!rawType) return items;
  const type = validateType(rawType);
  return items.filter((item) => item.type === type);
}

function taskRow(ctx, item) {
  return {
    task_id: item.taskId,
    taskview_id: Number(item.task.id),
    state: taskState(ctx, item.task),
    title: item.task.description,
  };
}

async function loadTasks(ctx, options) {
  const managed = await listManagedTasks(ctx);
  return { managed, filtered: filterByType(managed, options.type) };
}

async function commandStatus(ctx, positionals, options) {
  if (positionals.length !== 2) throw new Error(USAGE);
  parseTaskId(positionals[1]);
  const status = await getTaskStatus(ctx, positionals[1]);
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          task_id: positionals[1],
          state: status.state,
          taskview_id: status.task ? Number(status.task.id) : null,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    process.stdout.write(`${status.state}\n`);
  }
}

async function commandState(ctx, positionals, options) {
  if (positionals.length !== 1) throw new Error(USAGE);
  const { filtered } = await loadTasks(ctx, options);
  if (options.json) {
    const map = {};
    for (const item of filtered) map[item.taskId] = taskState(ctx, item.task);
    process.stdout.write(`${JSON.stringify(map, null, 2)}\n`);
    return;
  }
  const rows = filtered.map((item) => {
    const row = taskRow(ctx, item);
    return `${row.task_id}\t${row.state}\t#${row.taskview_id}\t${row.title}`;
  });
  process.stdout.write(
    rows.length > 0 ? `${rows.join("\n")}\n` : "无受管任务\n",
  );
}

async function commandPending(ctx, positionals, options) {
  if (positionals.length !== 1) throw new Error(USAGE);
  const { filtered } = await loadTasks(ctx, options);
  const pending = filtered.filter(
    (item) => taskState(ctx, item.task) === "pending",
  );
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        pending.map((item) => taskRow(ctx, item)),
        null,
        2,
      )}\n`,
    );
    return;
  }
  if (pending.length === 0) {
    process.stdout.write("无 pending 任务\n");
    return;
  }
  process.stdout.write(
    `${pending
      .map((item) => {
        const row = taskRow(ctx, item);
        return `${row.task_id}\t#${row.taskview_id}\t${row.title}`;
      })
      .join("\n")}\n`,
  );
}

async function commandReady(ctx, positionals, options) {
  if (positionals.length !== 1) throw new Error(USAGE);
  const managed = await listManagedTasks(ctx);
  const filtered = filterByType(managed, options.type);
  const edges = await ctx.client.listEdges(ctx.goal.id);
  const states = new Map(
    managed.map((item) => [item.taskId, taskState(ctx, item.task)]),
  );
  const managedByViewId = new Map(
    managed.map((item) => [Number(item.task.id), item]),
  );
  const candidates = filtered.filter(
    (item) => states.get(item.taskId) === "pending",
  );
  const ready = [];
  const blocked = [];
  for (const item of candidates) {
    const upstreamViewIds = edges
      .filter((edge) => edge.toTaskId === Number(item.task.id))
      .map((edge) => edge.fromTaskId);
    const blockers = [];
    for (const upstreamViewId of upstreamViewIds) {
      const upstream = managedByViewId.get(upstreamViewId);
      const upstreamId = upstream?.taskId ?? `#${upstreamViewId}`;
      const upstreamState = upstream ? states.get(upstream.taskId) : "missing";
      if (upstreamState !== "exited")
        blockers.push({ task_id: upstreamId, state: upstreamState });
    }
    const row = { ...taskRow(ctx, item), blockers };
    if (blockers.length === 0) ready.push(row);
    else blocked.push(row);
  }
  if (options.json) {
    process.stdout.write(`${JSON.stringify({ ready, blocked }, null, 2)}\n`);
    return;
  }
  if (ready.length === 0) {
    process.stdout.write("可准入队列为空\n");
  } else {
    process.stdout.write("可准入队列:\n");
    for (const row of ready)
      process.stdout.write(
        `  ${row.task_id}\t#${row.taskview_id}\t${row.title}\n`,
      );
  }
  if (blocked.length > 0) {
    process.stdout.write("阻塞任务:\n");
    for (const row of blocked) {
      const reason = row.blockers
        .map((item) => `${item.task_id}(${item.state})`)
        .join(",");
      process.stdout.write(
        `  ${row.task_id}\t#${row.taskview_id}\t${row.title}\t<- ${reason}\n`,
      );
    }
  }
}

async function commandTrace(ctx, positionals, options) {
  if (positionals.length !== 2) throw new Error(USAGE);
  parseTaskId(positionals[1]);
  const managed = await listManagedTasks(ctx);
  const item = await findManagedTask(ctx, positionals[1], managed);
  const state = taskState(ctx, item.task);
  const edges = await ctx.client.listEdges(ctx.goal.id);
  const summary = summarizeDependencies(edges, managed).get(
    Number(item.task.id),
  ) ?? { upstream: [], downstream: [] };
  const tags = await ctx.client.listTags(ctx.goal.id);
  const tagNames = (Array.isArray(item.task.tags) ? item.task.tags : [])
    .map(
      (tagId) =>
        tags.find((tag) => Number(tag.id) === Number(tagId))?.name ??
        `#${tagId}`,
    )
    .sort();
  let history = [];
  let historyError = null;
  try {
    history = await ctx.client.fetchTaskHistory(Number(item.task.id));
  } catch (error) {
    if (error?.status === 403)
      historyError = "无权限读取历史(缺 task_can_access_history)";
    else throw error;
  }
  const audit = parseAuditLines(item.task.note);
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          task_id: item.taskId,
          taskview_id: Number(item.task.id),
          state,
          title: item.task.description,
          slug: item.slug,
          tags: tagNames,
          upstream: summary.upstream,
          downstream: summary.downstream,
          audit,
          history,
          history_error: historyError,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }
  process.stdout.write(`任务: ${item.taskId} (TaskView #${item.task.id})\n`);
  process.stdout.write(`状态: ${state}\n`);
  process.stdout.write(`标题: ${item.task.description}\n`);
  process.stdout.write(
    `标签: ${tagNames.length > 0 ? tagNames.join(",") : "无"}\n`,
  );
  process.stdout.write(
    `上游依赖: ${summary.upstream.length > 0 ? summary.upstream.join(",") : "无"}\n`,
  );
  process.stdout.write(
    `下游任务: ${summary.downstream.length > 0 ? summary.downstream.join(",") : "无"}\n`,
  );
  process.stdout.write("审计:\n");
  if (audit.length === 0) process.stdout.write("  (无)\n");
  for (const line of audit) process.stdout.write(`  ${line}\n`);
  if (historyError) {
    process.stdout.write(`历史记录: ${historyError}\n`);
  } else {
    process.stdout.write(`历史记录: ${history.length} 条\n`);
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { options, positionals } = parseOptions(rest, ["type"]);
  const allowed = new Set(["type", "json"]);
  for (const key of Object.keys(options)) {
    if (!allowed.has(key)) throw new Error(`未知选项:--${key}`);
  }
  if (!command) throw new Error(USAGE);
  if (command === "status") {
    const ctx = await createContext();
    await commandStatus(ctx, [command, ...positionals], options);
    return;
  }
  if (command === "trace") {
    const ctx = await createContext();
    await commandTrace(ctx, [command, ...positionals], options);
    return;
  }
  if (command === "state" || command === "pending" || command === "ready") {
    const ctx = await createContext();
    const args = [command, ...positionals];
    if (command === "state") await commandState(ctx, args, options);
    else if (command === "pending") await commandPending(ctx, args, options);
    else await commandReady(ctx, args, options);
    return;
  }
  throw new Error(`未知命令:${command}\n${USAGE}`);
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
