#!/usr/bin/env node
// 故事 graph 镜像:以 docs/user-story/*/story.md 与 docs/admin-story/*/story.md frontmatter 为真源,向 TaskView 同步
// 缺失任务补建、依赖边回写、story:*/epic:* 标签同步。幂等;--dry-run 只读预检。
// 真源契约见 docs/adr/taskview.md「故事 graph 镜像」节。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseOptions } from "./args.mjs";
import { resolveActor } from "./core.mjs";
import {
  createContext,
  listManagedTasks,
  mirrorStoryTask,
  registerTask,
} from "./service.mjs";
import { storyToHtml } from "./story-html.mjs";

const USAGE =
  "用法:node scripts/taskview/mirror-stories.mjs [--dry-run] [--json] [--actor <name>]";

const ALLOWED_VALUE_KEYS = ["actor"];
const ALLOWED_FLAG_KEYS = ["json", "dry-run"];

const STORY_STATUSES = ["draft", "approved", "deferred", "wont-do"];
const STATUS_TAGS = {
  approved: "story:approved",
  deferred: "story:deferred",
  "wont-do": "story:wont-do",
};
const STORY_ROOTS = ["docs/user-story", "docs/admin-story"].map((rel) =>
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", rel),
);

// 解析 story.md frontmatter 的镜像字段;缺字段/非法值即报错,镜像不做静默猜测。
function parseStoryMeta(raw, label) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) throw new Error(`${label}: 未找到 frontmatter`);
  const lines = m[1].split(/\r?\n/);
  const read = (key) => {
    const line = lines.find((l) => l.startsWith(`${key}:`));
    return line ? line.slice(key.length + 1).trim() : null;
  };
  const status = read("status");
  if (!status || !STORY_STATUSES.includes(status))
    throw new Error(
      `${label}: status 缺失或非法(${status ?? "无"};合法:${STORY_STATUSES.join("/")})`,
    );
  const dependsRaw = read("depends");
  if (dependsRaw === null) throw new Error(`${label}: depends 缺失`);
  const inner = dependsRaw.replace(/^\[/, "").replace(/\]$/, "").trim();
  const depends = inner
    ? inner
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  for (const dep of depends) {
    if (!/^AXY-\d+$/.test(dep))
      throw new Error(`${label}: depends 项非法:${dep}(须为 AXY-N)`);
  }
  const epic = read("epic");
  const priority = read("priority");
  const points = read("points");
  return { status, depends, epic, priority, points };
}

function listStoryFiles() {
  const dirs = STORY_ROOTS.flatMap((root) =>
    fs
      .readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^AXY-\d+-/.test(e.name))
      .map((e) => ({ name: e.name, root })),
  ).sort((a, b) => {
    const na = Number(a.name.match(/^AXY-(\d+)/)[1]);
    const nb = Number(b.name.match(/^AXY-(\d+)/)[1]);
    return na - nb;
  });
  return dirs.map(({ name: dir, root }) => {
    const taskId = dir.match(/^(AXY-\d+)/)[1];
    const slug = dir.slice(taskId.length + 1);
    const filePath = path.join(root, dir, "story.md");
    const raw = fs.readFileSync(filePath, "utf8");
    const meta = parseStoryMeta(raw, taskId);
    return { taskId, slug, dir, filePath, raw, meta };
  });
}

// 只读预检:逐条比对 TaskView 现状,产出计划与错误清单,不做任何写操作。
function planEntry(entry, managed, tagNamesById, edgeTaskIds) {
  const { taskId, slug, meta } = entry;
  const item = managed.find((i) => i.taskId === taskId);
  const desiredTags = [
    STATUS_TAGS[meta.status],
    meta.epic ? `epic:${meta.epic}` : null,
  ].filter(Boolean);
  if (!item) {
    return {
      taskId,
      action: "create",
      slug,
      tags: desiredTags,
      deps: meta.depends,
    };
  }
  const parsedTitle = item.task.description;
  if (item.slug !== slug || parsedTitle !== `[${taskId}] ${slug}`) {
    return {
      taskId,
      action: "error",
      message: `在册标题「${parsedTitle}」与故事 slug「${slug}」不一致,先裁决真源`,
    };
  }
  const currentTagNames = (Array.isArray(item.task.tags) ? item.task.tags : [])
    .map((id) => tagNamesById.get(Number(id)))
    .filter(Boolean);
  const tagsAdd = desiredTags.filter((t) => !currentTagNames.includes(t));
  const tagsRemove = currentTagNames.filter(
    (t) =>
      (t.startsWith("story:") || t.startsWith("epic:")) &&
      !desiredTags.includes(t),
  );
  const incoming = edgeTaskIds
    .filter((e) => e.to === Number(item.task.id))
    .map((e) => e.from);
  const depsAdd = meta.depends.filter((dep) => !incoming.includes(dep));
  const depsRemove = incoming.filter((dep) => !meta.depends.includes(dep));
  const clean =
    tagsAdd.length === 0 &&
    tagsRemove.length === 0 &&
    depsAdd.length === 0 &&
    depsRemove.length === 0;
  return {
    taskId,
    action: clean ? "clean" : "sync",
    slug,
    tagsAdd,
    tagsRemove,
    depsAdd,
    depsRemove,
  };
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
  const dryRun = options["dry-run"] === true;
  const actor = resolveActor(options.actor);

  const stories = listStoryFiles();
  const ctx = await createContext();
  const managed = await listManagedTasks(ctx);
  const allTags = await ctx.client.listTags(ctx.goal.id);
  const tagNamesById = new Map(
    allTags.map((t) => [Number(t.id), String(t.name)]),
  );
  const edges = await ctx.client.listEdges(ctx.goal.id);
  const idToTaskId = new Map(managed.map((i) => [Number(i.task.id), i.taskId]));
  const edgeTaskIds = edges
    .map((e) => ({
      from: idToTaskId.get(Number(e.fromTaskId)),
      to: Number(e.toTaskId),
    }))
    .filter((e) => e.from);
  // 依赖预检:目标必须落在故事集合或 TaskView 在册任务内
  const storyIds = new Set(stories.map((s) => s.taskId));
  for (const s of stories) {
    for (const dep of s.meta.depends) {
      if (storyIds.has(dep)) continue;
      if (managed.some((i) => i.taskId === dep)) continue;
      throw new Error(
        `${s.taskId} 依赖的 ${dep} 既无故事文档也不在 TaskView,先裁决该依赖`,
      );
    }
  }

  const plan = stories.map((s) =>
    planEntry(s, managed, tagNamesById, edgeTaskIds),
  );
  const errors = plan.filter((p) => p.action === "error");

  if (dryRun) {
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify({ dry_run: true, plan }, null, 2)}\n`,
      );
      return;
    }
    for (const p of plan) {
      if (p.action === "create")
        process.stdout.write(
          `[create] ${p.taskId} (${p.slug}) tags=${p.tags.join(",") || "无"} deps=${p.deps.join(",") || "无"}\n`,
        );
      else if (p.action === "sync")
        process.stdout.write(
          `[sync]   ${p.taskId} deps+${p.depsAdd.join(",") || "-"} deps-${p.depsRemove.join(",") || "-"} tags+${p.tagsAdd.join(",") || "-"} tags-${p.tagsRemove.join(",") || "-"}\n`,
        );
      else if (p.action === "clean")
        process.stdout.write(`[clean]  ${p.taskId}\n`);
      else process.stdout.write(`[error]  ${p.taskId}: ${p.message}\n`);
    }
    const counts = plan.reduce(
      (acc, p) => ((acc[p.action] = (acc[p.action] ?? 0) + 1), acc),
      {},
    );
    process.stdout.write(
      `预检汇总:${JSON.stringify(counts)}(故事 ${stories.length} 条;TaskView 中无故事文档的在册任务不归镜像管)\n`,
    );
    if (errors.length > 0) process.exitCode = 1;
    return;
  }

  // 执行:先补建缺失任务(不带依赖,依赖统一由镜像步同步),再逐条镜像。
  const created = [];
  const results = [];
  const runErrors = [];
  for (const p of plan) {
    if (p.action !== "create") continue;
    const entry = stories.find((s) => s.taskId === p.taskId);
    const storyHtml = storyToHtml(entry.raw);
    const result = await registerTask(ctx, {
      taskId: p.taskId,
      slug: p.slug,
      dependsOn: null,
      story: storyHtml || null,
      actor,
    });
    created.push({
      taskId: p.taskId,
      taskview_id: Number(result.item.task.id),
    });
  }
  const refreshed = await listManagedTasks(ctx);
  for (const entry of stories) {
    const meta = entry.meta;
    const tags = [
      STATUS_TAGS[meta.status],
      meta.epic ? `epic:${meta.epic}` : null,
    ].filter(Boolean);
    try {
      const result = await mirrorStoryTask(ctx, {
        taskId: entry.taskId,
        slug: entry.slug,
        dependsOn: meta.depends,
        tags,
        actor,
        managed: refreshed,
      });
      results.push({
        task_id: result.item.taskId,
        taskview_id: Number(result.item.task.id),
        state: result.state,
        deps: result.deps?.deps ?? [],
        tags: result.tags,
      });
    } catch (error) {
      runErrors.push({
        task_id: entry.taskId,
        message: error?.message ?? String(error),
      });
    }
  }
  if (options.json) {
    process.stdout.write(
      `${JSON.stringify({ created, mirrored: results, errors: runErrors }, null, 2)}\n`,
    );
  } else {
    for (const c of created)
      process.stdout.write(
        `[created] ${c.taskId} (TaskView #${c.taskview_id}, pending, 故事正文已写入)\n`,
      );
    for (const r of results)
      process.stdout.write(
        `[mirrored] ${r.task_id} (${r.state}) deps=${r.deps.join(",") || "无"} tags=${r.tags.join(",") || "无"}\n`,
      );
    for (const e of runErrors)
      process.stdout.write(`[error]   ${e.task_id}: ${e.message}\n`);
    process.stdout.write(
      `镜像完成:补建 ${created.length},同步 ${results.length},错误 ${runErrors.length}\n`,
    );
  }
  if (runErrors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`错误:${error?.message ?? error}\n`);
  process.exitCode = 1;
});
