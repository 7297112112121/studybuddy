// TaskView 领域操作:项目/状态解析、受管任务查找、依赖图同步、标签与审计。

import { loadTaskViewConfig } from "./config.mjs";
import { TaskViewClient } from "./client.mjs";
import {
  TASK_TYPES,
  appendAuditLine,
  escapeHtml,
  formatAuditLine,
  formatTitle,
  parseAuditLines,
  parseTaskId,
  parseTitle,
  resolveActor,
  resolveNow,
  transitionState,
  wouldCreateCycle,
} from "./core.mjs";

export async function createContext(config = loadTaskViewConfig()) {
  const client = new TaskViewClient(config);
  const goal = await client.resolveGoal();
  const statuses = await client.resolveStatuses(goal.id);
  return { config, client, goal, statuses };
}

async function hydrateTask(ctx, task) {
  const full = await ctx.client.fetchTask(Number(task.id));
  if (!full) throw new Error(`TaskView 中找不到任务 #${task.id}`);
  const merged = { ...task, ...full };
  if (Array.isArray(task.tags) && !Array.isArray(full.tags))
    merged.tags = task.tags;
  if (typeof task.note === "string" && typeof full.note !== "string")
    merged.note = task.note;
  return merged;
}

export function taskState(ctx, task) {
  if (!task) return "missing";
  const matches = Object.entries(ctx.statuses).filter(
    ([, status]) => Number(status.id) === Number(task.statusId),
  );
  if (matches.length === 0) {
    throw new Error(
      `任务 ${task.description ?? task.id} 的状态列 id=${task.statusId} 不在 pending/admitted/exited 映射中;请检查 TaskView 看板状态列或 TASKVIEW_STATUS_* 配置`,
    );
  }
  return matches[0][0];
}

export function managedType(task, ctx) {
  const parsed = parseTitle(task.description);
  if (!parsed) return null;
  return parsed.type;
}

export function listManagedTasksFromRaw(tasks) {
  return tasks
    .map((task) => {
      const parsed = parseTitle(task.description);
      return parsed ? { ...parsed, task } : null;
    })
    .filter(Boolean);
}

export async function listManagedTasks(ctx) {
  const raw = await ctx.client.listTasks(ctx.goal.id);
  const managed = listManagedTasksFromRaw(raw);
  const duplicates = new Map();
  for (const item of managed) {
    if (!duplicates.has(item.taskId)) duplicates.set(item.taskId, []);
    duplicates.get(item.taskId).push(item);
  }
  const dup = [...duplicates.entries()].filter(([, items]) => items.length > 1);
  if (dup.length > 0) {
    throw new Error(
      `TaskView 中存在重复编号任务:${dup.map(([id, items]) => `${id}(taskView id:${items.map((i) => i.task.id).join(",")})`).join(";")}`,
    );
  }
  return managed;
}

export async function findManagedTask(ctx, taskId, managed) {
  const parsed = parseTaskId(taskId);
  const items = managed ?? (await listManagedTasks(ctx));
  const item = items.find((entry) => entry.taskId === parsed.taskId);
  if (!item)
    throw new Error(
      `TaskView 中无任务 ${parsed.taskId} 记录(先执行 register.mjs 登记)`,
    );
  return item;
}

export async function getTaskStatus(ctx, taskId) {
  const items = await listManagedTasks(ctx);
  const parsed = parseTaskId(taskId);
  const item = items.find((entry) => entry.taskId === parsed.taskId);
  if (!item) return { state: "missing", task: null, item: null };
  return { state: taskState(ctx, item.task), task: item.task, item };
}

export async function ensureTypeTag(ctx, task, type) {
  const tagName = `${ctx.config.tagPrefix}${type}`;
  const tag = await ctx.client.ensureTag(ctx.goal.id, tagName);
  const currentTags = Array.isArray(task.tags) ? task.tags.map(Number) : [];
  if (!currentTags.includes(Number(tag.id))) {
    await ctx.client.toggleTag(Number(tag.id), Number(task.id));
    task.tags = [...currentTags, Number(tag.id)];
  }
  return tag;
}

function dependencyAuditLine({ actor, deps, branch, timestamp }) {
  return formatAuditLine({
    event: "deps_declared",
    actor,
    ts: timestamp ?? resolveNow(),
    branch,
    deps: deps.length > 0 ? deps.join(",") : "none",
  });
}

export async function syncDependencies(
  ctx,
  task,
  depIds,
  { actor = resolveActor(), branch, managed, timestamp } = {},
) {
  const items = managed ?? (await listManagedTasks(ctx));
  const byTaskId = new Map(items.map((item) => [item.taskId, item]));
  const self = parseTitle(task.description);
  const desired = [];
  for (const depId of depIds) {
    if (depId === self?.taskId) throw new Error(`任务 ${depId} 不能依赖自身`);
    const dep = byTaskId.get(depId);
    if (!dep)
      throw new Error(`依赖任务 ${depId} 不存在于 TaskView(先登记上游任务)`);
    desired.push(dep);
  }

  const edges = await ctx.client.listEdges(ctx.goal.id);
  const taskViewId = Number(task.id);
  const incoming = edges.filter((edge) => edge.toTaskId === taskViewId);
  const desiredViewIds = new Set(desired.map((dep) => Number(dep.task.id)));
  const toDelete = incoming.filter(
    (edge) => !desiredViewIds.has(edge.fromTaskId),
  );
  const toAdd = [];
  const simulated = edges.filter((edge) => !toDelete.includes(edge));

  for (const dep of desired) {
    const depViewId = Number(dep.task.id);
    const exists = simulated.some(
      (edge) => edge.fromTaskId === depViewId && edge.toTaskId === taskViewId,
    );
    if (exists) continue;
    if (wouldCreateCycle(simulated, depViewId, taskViewId)) {
      throw new Error(`依赖 ${dep.taskId} -> ${self.taskId} 会形成循环依赖`);
    }
    toAdd.push(dep);
    simulated.push({
      id: -toAdd.length,
      fromTaskId: depViewId,
      toTaskId: taskViewId,
    });
  }

  for (const edge of toDelete) {
    await ctx.client.deleteEdge(edge.id);
  }
  for (const dep of toAdd) {
    await ctx.client.addEdge(Number(dep.task.id), taskViewId);
  }

  const line = dependencyAuditLine({
    actor,
    deps: desired.map((dep) => dep.taskId),
    branch,
    timestamp,
  });
  const note = appendAuditLine(task.note, line);
  const updated = await ctx.client.updateTask({ id: Number(task.id), note });
  task.note = note;
  if (updated) Object.assign(task, { ...updated, note });
  return { deps: desired.map((dep) => dep.taskId), line };
}

// 镜像域标签前缀:仅 story:*/epic:* 归镜像同步,type:* 由登记/流转管辖。
const MIRROR_TAG_PREFIXES = ["story:", "epic:"];

// 同步镜像域标签:缺则打、多则摘(域外标签一律不动);幂等。
export async function syncStoryTags(ctx, task, desiredNames) {
  const all = await ctx.client.listTags(ctx.goal.id);
  const byName = new Map(all.map((tag) => [String(tag.name), tag]));
  const nameById = new Map(
    all.map((tag) => [Number(tag.id), String(tag.name)]),
  );
  const currentIds = Array.isArray(task.tags) ? task.tags.map(Number) : [];
  const desired = new Set(desiredNames);
  const applied = [];
  for (const name of desiredNames) {
    let tag = byName.get(name);
    if (!tag) {
      tag = await ctx.client.ensureTag(ctx.goal.id, name);
      byName.set(name, tag);
      nameById.set(Number(tag.id), name);
    }
    if (!currentIds.includes(Number(tag.id))) {
      await ctx.client.toggleTag(Number(tag.id), Number(task.id));
      currentIds.push(Number(tag.id));
    }
    applied.push(name);
  }
  for (const id of [...currentIds]) {
    const name = nameById.get(id);
    if (!name) continue;
    if (!MIRROR_TAG_PREFIXES.some((prefix) => name.startsWith(prefix)))
      continue;
    if (desired.has(name)) continue;
    await ctx.client.toggleTag(id, Number(task.id));
    currentIds.splice(currentIds.indexOf(id), 1);
  }
  task.tags = currentIds;
  return applied;
}

// 故事镜像:对已存在任务(任意状态,含 exited)同步标签与依赖边,不改状态不改正文。
// slug/标题校验与 registerTask 同源;任务缺失返回 missing,由调用方决定是否补建。
export async function mirrorStoryTask(
  ctx,
  {
    taskId,
    slug,
    dependsOn = null,
    tags = [],
    actor = resolveActor(),
    timestamp,
    managed,
  } = {},
) {
  const parsed = parseTaskId(taskId);
  const title = formatTitle(parsed.taskId, slug);
  const items = managed ?? (await listManagedTasks(ctx));
  const existing = items.find((item) => item.taskId === parsed.taskId);
  if (!existing) return { action: "missing", taskId: parsed.taskId };
  existing.task = await hydrateTask(ctx, existing.task);
  if (existing.slug !== slug || existing.task.description !== title) {
    throw new Error(
      `任务编号 ${parsed.taskId} 已被 TaskView 任务 #${existing.task.id} 占用(标题:${existing.task.description});镜像 slug(${slug})与在册 slug 不一致,先裁决双方真源`,
    );
  }
  await ensureTypeTag(ctx, existing.task, parsed.type);
  const appliedTags = await syncStoryTags(ctx, existing.task, tags);
  let deps = null;
  if (dependsOn !== null) {
    deps = await syncDependencies(ctx, existing.task, dependsOn, {
      actor,
      managed: items,
      timestamp,
    });
  }
  return {
    action: "mirrored",
    item: existing,
    title,
    deps,
    tags: appliedTags,
    state: taskState(ctx, existing.task),
  };
}

export async function registerTask(
  ctx,
  {
    taskId,
    slug,
    dependsOn = null,
    branch,
    story = null,
    updateNote = false,
    actor = resolveActor(),
    timestamp,
  } = {},
) {
  const parsed = parseTaskId(taskId);
  const title = formatTitle(parsed.taskId, slug);
  const items = await listManagedTasks(ctx);
  const existing = items.find((item) => item.taskId === parsed.taskId);
  const now = timestamp ?? resolveNow();

  if (existing) {
    existing.task = await hydrateTask(ctx, existing.task);
    if (existing.slug !== slug || existing.task.description !== title) {
      throw new Error(
        `任务编号 ${parsed.taskId} 已被 TaskView 任务 #${existing.task.id} 占用(标题:${existing.task.description});禁止复用编号或更改 slug`,
      );
    }
    if (updateNote && story) {
      const storyText = String(story).trim();
      const currentNote = String(existing.task.note ?? "");
      if (!currentNote.startsWith(storyText)) {
        const auditParagraphs = parseAuditLines(currentNote)
          .map((line) => `<p>${escapeHtml(line)}</p>`)
          .join("\n");
        const note = auditParagraphs
          ? `${storyText}\n${auditParagraphs}`
          : storyText;
        const updated = await ctx.client.updateTask({
          id: Number(existing.task.id),
          note,
        });
        existing.task.note = note;
        if (updated) Object.assign(existing.task, { ...updated, note });
      }
      const noteState = taskState(ctx, existing.task);
      return {
        action: "note-updated",
        item: existing,
        title,
        deps: null,
        state: noteState,
      };
    }
    const state = taskState(ctx, existing.task);
    if (state === "exited")
      throw new Error(`任务 ${parsed.taskId} 已 exited,禁止重复登记`);
    if (state === "admitted")
      throw new Error(`任务 ${parsed.taskId} 已 admitted 在途,禁止重复登记`);
    await ensureTypeTag(ctx, existing.task, parsed.type);
    let deps = null;
    if (dependsOn !== null) {
      deps = await syncDependencies(ctx, existing.task, dependsOn, {
        actor,
        branch,
        managed: items,
        timestamp: now,
      });
    }
    return { action: "existing", item: existing, title, deps, state };
  }

  const registeredLine = formatAuditLine({
    event: "registered",
    actor,
    ts: now,
    branch,
    slug,
  });
  const baseNote = appendAuditLine("", registeredLine);
  const initialNote = story ? `${String(story).trim()}\n${baseNote}` : baseNote;
  const created = await ctx.client.createTask({
    goalId: Number(ctx.goal.id),
    description: title,
    note: initialNote,
    statusId: Number(ctx.statuses.pending.id),
    complete: false,
  });
  if (typeof created.note !== "string") created.note = initialNote;
  if (!Array.isArray(created.tags)) created.tags = [];
  const item = { ...parseTitle(created.description), task: created };
  await ensureTypeTag(ctx, created, parsed.type);
  const refreshedItems = [...items, item];
  let deps = null;
  if (dependsOn !== null) {
    deps = await syncDependencies(ctx, created, dependsOn, {
      actor,
      branch,
      managed: refreshedItems,
      timestamp: now,
    });
  }
  return {
    action: "created",
    item: { ...item, task: created },
    title,
    deps,
    state: "pending",
  };
}

export async function transitionTask(
  ctx,
  {
    taskId,
    nextState,
    commitSha,
    evidence,
    actor = resolveActor(),
    timestamp,
  } = {},
) {
  const parsed = parseTaskId(taskId);
  const items = await listManagedTasks(ctx);
  const existing = items.find((item) => item.taskId === parsed.taskId);
  if (!existing)
    throw new Error(
      `TaskView 中无任务 ${parsed.taskId} 记录(先执行 register.mjs 登记)`,
    );
  existing.task = await hydrateTask(ctx, existing.task);
  const current = taskState(ctx, existing.task);
  const transition = transitionState(current, nextState);
  if (!transition.ok) throw new Error(transition.reason);
  if (!transition.changed) {
    return { changed: false, state: current, task: existing.task };
  }

  const now = timestamp ?? resolveNow();
  const line = formatAuditLine({
    event: nextState,
    actor,
    ts: now,
    commit_sha: commitSha,
    evidence,
  });
  const note = appendAuditLine(existing.task.note, line);
  const updated = await ctx.client.updateTask({
    id: Number(existing.task.id),
    statusId: Number(ctx.statuses[nextState].id),
    complete: nextState === "exited",
    note,
  });
  if (!updated)
    throw new Error(`TaskView 更新任务 ${parsed.taskId} 状态失败:响应为空`);
  return { changed: true, state: nextState, task: updated, line };
}

export function summarizeDependencies(edges, tasks) {
  const managedByViewId = new Map(
    tasks.map((item) => [Number(item.task.id), item]),
  );
  const byViewId = new Map();
  for (const item of tasks) {
    byViewId.set(Number(item.task.id), { upstream: [], downstream: [] });
  }
  for (const edge of edges) {
    const from = managedByViewId.get(edge.fromTaskId);
    const to = managedByViewId.get(edge.toTaskId);
    if (from && to) {
      byViewId.get(Number(to.task.id)).upstream.push(from.taskId);
      byViewId.get(Number(from.task.id)).downstream.push(to.taskId);
    }
  }
  return byViewId;
}

export function availableTypes() {
  return TASK_TYPES.join("/");
}
