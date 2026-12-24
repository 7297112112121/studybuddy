#!/usr/bin/env node
// 手动/AI 状态流转:pending -> admitted(admit),admitted -> exited(exit);幂等且禁止跳转。

import { parseOptions } from "./args.mjs";
import { resolveActor } from "./core.mjs";
import { createContext, transitionTask } from "./service.mjs";

const USAGE =
  "用法:node scripts/taskview/transition.mjs <admit|exit> <TYPE-N> [--commit-sha <sha>] [--evidence <text>] [--actor <name>] [--json]";

const ALLOWED_VALUE_KEYS = ["commit-sha", "evidence", "actor"];

function isTaskViewUnreachable(error) {
  return String(error?.message ?? "").includes("无法连接 TaskView");
}

async function main() {
  const { options, positionals } = parseOptions(
    process.argv.slice(2),
    ALLOWED_VALUE_KEYS,
  );
  for (const key of Object.keys(options)) {
    if (key !== "json" && !ALLOWED_VALUE_KEYS.includes(key))
      throw new Error(`未知选项:--${key}`);
  }
  if (positionals.length !== 2) throw new Error(USAGE);
  const [action, taskId] = positionals;
  if (action !== "admit" && action !== "exit")
    throw new Error(`未知动作:${action}\n${USAGE}`);
  const nextState = action === "admit" ? "admitted" : "exited";
  const commitSha = options["commit-sha"];
  if (commitSha !== undefined && !/^[0-9a-fA-F]{7,40}$/.test(commitSha)) {
    throw new Error(
      `--commit-sha 必须为 7~40 位十六进制提交号,实际:${commitSha}`,
    );
  }
  const actor = resolveActor(options.actor);
  // CHORE-23 批准的降级:TaskView 不可达时警告跳过,不阻断收束流程。
  try {
    const ctx = await createContext();
    const result = await transitionTask(ctx, {
      taskId,
      nextState,
      commitSha,
      evidence: options.evidence,
      actor,
    });
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(
          {
            task_id: taskId,
            taskview_id: Number(result.task.id),
            state: result.state,
            changed: result.changed,
          },
          null,
          2,
        )}\n`,
      );
      return;
    }
    if (result.changed) {
      process.stdout.write(
        `状态已更新: ${taskId} -> ${result.state} (TaskView #${result.task.id})\n`,
      );
    } else {
      process.stdout.write(
        `状态未变化(幂等): ${taskId} 已是 ${result.state} (TaskView #${result.task.id})\n`,
      );
    }
  } catch (error) {
    if (!isTaskViewUnreachable(error)) throw error;
    process.stderr.write(
      `警告:TaskView 不可达,状态流转降级跳过:${taskId} -> ${nextState}(未写入)\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
