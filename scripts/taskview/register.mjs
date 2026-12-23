#!/usr/bin/env node
// 登记 TaskView 任务(pending)并同步类型标签与依赖图;重复执行幂等。

import { parseOptions } from "./args.mjs";
import { parseDependsOn, parseTaskId, resolveActor } from "./core.mjs";
import { createContext, registerTask } from "./service.mjs";

const USAGE =
  "用法:node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> [--depends-on <CSV>] [--branch <branch>] [--actor <name>] [--json]";

const ALLOWED_VALUE_KEYS = ["task-id", "slug", "depends-on", "branch", "actor"];

async function main() {
  const { options, positionals } = parseOptions(
    process.argv.slice(2),
    ALLOWED_VALUE_KEYS,
  );
  if (positionals.length > 0)
    throw new Error(`${USAGE}\n多余参数:${positionals.join(" ")}`);
  for (const key of Object.keys(options)) {
    if (key !== "json" && !ALLOWED_VALUE_KEYS.includes(key))
      throw new Error(`未知选项:--${key}`);
  }
  const taskId = options["task-id"];
  const slug = options.slug;
  if (!taskId || !slug) throw new Error(USAGE);
  parseTaskId(taskId);
  const dependsOn = parseDependsOn(options["depends-on"]);
  const actor = resolveActor(options.actor);
  const ctx = await createContext();
  const result = await registerTask(ctx, {
    taskId,
    slug,
    dependsOn,
    branch: options.branch,
    actor,
  });
  const task = result.item.task;
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          action: result.action,
          task_id: result.item.taskId,
          taskview_id: Number(task.id),
          state: result.state,
          title: result.title,
          depends_on: result.deps?.deps ?? null,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }
  const label = result.action === "created" ? "任务已登记" : "任务已在册(幂等)";
  process.stdout.write(
    `${label}: ${result.item.taskId} (TaskView #${task.id}, ${result.state})\n`,
  );
  process.stdout.write(`标题: ${result.title}\n`);
  if (result.deps) {
    process.stdout.write(
      `依赖: ${result.deps.deps.length > 0 ? result.deps.deps.join(",") : "无"}\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
