#!/usr/bin/env node
// 登记 TaskView 任务(pending)并同步类型标签与依赖图;重复执行幂等。

import fs from "node:fs";

import { parseOptions } from "./args.mjs";
import { parseDependsOn, parseTaskId, resolveActor } from "./core.mjs";
import { createContext, registerTask } from "./service.mjs";
import { storyToHtml } from "./story-html.mjs";

const USAGE =
  "用法:node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> [--depends-on <CSV>] [--branch <branch>] [--story <path>] [--update-note] [--actor <name>] [--json]";

const ALLOWED_VALUE_KEYS = [
  "task-id",
  "slug",
  "depends-on",
  "branch",
  "actor",
  "story",
];
const ALLOWED_FLAG_KEYS = ["json", "update-note"];

function isTaskViewUnreachable(error) {
  return String(error?.message ?? "").includes("无法连接 TaskView");
}

async function main() {
  const { options, positionals } = parseOptions(
    process.argv.slice(2),
    ALLOWED_VALUE_KEYS,
  );
  if (positionals.length > 0)
    throw new Error(`${USAGE}\n多余参数:${positionals.join(" ")}`);
  for (const key of Object.keys(options)) {
    if (!ALLOWED_FLAG_KEYS.includes(key) && !ALLOWED_VALUE_KEYS.includes(key))
      throw new Error(`未知选项:--${key}`);
  }
  const taskId = options["task-id"];
  const slug = options.slug;
  if (!taskId || !slug) throw new Error(USAGE);
  parseTaskId(taskId);
  const dependsOn = parseDependsOn(options["depends-on"]);
  const actor = resolveActor(options.actor);
  let story = null;
  if (options.story) {
    story = storyToHtml(fs.readFileSync(options.story, "utf8"));
    if (!story.trim()) throw new Error(`故事内容为空:${options.story}`);
  }
  // CHORE-23 批准的降级:TaskView 不可达时警告跳过,不阻断建树/收束流程。
  try {
    const ctx = await createContext();
    const result = await registerTask(ctx, {
      taskId,
      slug,
      dependsOn,
      branch: options.branch,
      story,
      updateNote: options["update-note"] === true,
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
    const label =
      result.action === "created"
        ? "任务已登记"
        : result.action === "note-updated"
          ? "任务描述已更新"
          : "任务已在册(幂等)";
    process.stdout.write(
      `${label}: ${result.item.taskId} (TaskView #${task.id}, ${result.state})\n`,
    );
    process.stdout.write(`标题: ${result.title}\n`);
    if (result.deps) {
      process.stdout.write(
        `依赖: ${result.deps.deps.length > 0 ? result.deps.deps.join(",") : "无"}\n`,
      );
    }
  } catch (error) {
    if (!isTaskViewUnreachable(error)) throw error;
    process.stderr.write(
      `警告:TaskView 不可达,登记降级跳过:${taskId}(pending 未登记,分支占用靠 git worktree list 核对)\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
