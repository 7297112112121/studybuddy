// TaskView 任务管理纯函数(零依赖,不触碰网络与文件系统)。

export const TASK_TYPES = Object.freeze([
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
export const TASK_STATES = Object.freeze(["pending", "admitted", "exited"]);
export const TRANSITIONS = Object.freeze({
  pending: ["admitted"],
  admitted: ["exited"],
  exited: [],
});

const TASK_ID_PATTERN = /^([A-Z]+)-([1-9][0-9]*)$/;
const TITLE_PATTERN = /^\[([A-Z]+-[0-9]+)\]\s*(.*)$/;
const AUDIT_PREFIX = "[taskview]";

export function parseTaskId(value) {
  const raw = String(value ?? "").trim();
  const match = TASK_ID_PATTERN.exec(raw);
  if (!match) {
    throw new Error(
      `任务编号须形如 TYPE-N(可选类型:${TASK_TYPES.join("/")}),实际:${raw || "<空>"}`,
    );
  }
  const [, type, numberText] = match;
  if (!TASK_TYPES.includes(type)) {
    throw new Error(
      `不支持的任务类型:${type}(可选类型:${TASK_TYPES.join("/")})`,
    );
  }
  return { taskId: raw, type, number: Number(numberText) };
}

export function validateType(type) {
  const raw = String(type ?? "")
    .trim()
    .toUpperCase();
  if (!TASK_TYPES.includes(raw)) {
    throw new Error(
      `不支持的任务类型:${type}(可选类型:${TASK_TYPES.join("/")})`,
    );
  }
  return raw;
}

export function formatTitle(taskId, slug) {
  const parsed = parseTaskId(taskId);
  const cleanSlug = String(slug ?? "").trim();
  if (!cleanSlug) throw new Error("slug 不得为空");
  if (/\s/.test(cleanSlug)) throw new Error(`slug 不得含空白:${cleanSlug}`);
  return `[${parsed.taskId}] ${cleanSlug}`;
}

export function parseTitle(title) {
  const raw = String(title ?? "").trim();
  const match = TITLE_PATTERN.exec(raw);
  if (!match) return null;
  let parsed;
  try {
    parsed = parseTaskId(match[1]);
  } catch {
    return null;
  }
  return { ...parsed, slug: match[2].trim(), title: raw };
}

export function parseDependsOn(input) {
  if (input === undefined || input === null) return null;
  const raw = String(input).trim();
  if (!raw) return [];
  const seen = new Set();
  const deps = [];
  for (const part of raw.split(",")) {
    const item = part.trim();
    if (!item) throw new Error(`依赖清单格式非法(逗号分隔 TYPE-N):${raw}`);
    const parsed = parseTaskId(item);
    if (!seen.has(parsed.taskId)) {
      seen.add(parsed.taskId);
      deps.push(parsed.taskId);
    }
  }
  return deps;
}

export function transitionState(current, next) {
  if (!TASK_STATES.includes(current)) {
    throw new Error(`未知当前状态:${current}`);
  }
  if (!TASK_STATES.includes(next)) {
    throw new Error(`未知目标状态:${next}`);
  }
  if (current === next) {
    return { ok: true, changed: false, state: current };
  }
  if (!TRANSITIONS[current].includes(next)) {
    return {
      ok: false,
      changed: false,
      state: current,
      reason: `状态机不允许 ${current} -> ${next}`,
    };
  }
  return { ok: true, changed: true, state: next };
}

export function computeMaxNumbers(tasks, baseline = {}) {
  const max = Object.fromEntries(TASK_TYPES.map((type) => [type, 0]));
  for (const type of TASK_TYPES) {
    const value = baseline?.[type];
    if (value !== undefined) {
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`编号基线 ${type} 非法:${value}`);
      }
      max[type] = value;
    }
  }
  for (const task of tasks) {
    const parsed = typeof task === "string" ? parseTitle(task) : task;
    if (!parsed) continue;
    max[parsed.type] = Math.max(max[parsed.type], parsed.number);
  }
  return max;
}

export function computeNextId(type, tasks, baseline = {}) {
  const cleanType = validateType(type);
  const max = computeMaxNumbers(tasks, baseline);
  return `${cleanType}-${max[cleanType] + 1}`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function decodeHtml(value) {
  return String(value ?? "")
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&");
}

function cleanField(value) {
  return String(value ?? "")
    .replaceAll("|", "/")
    .replaceAll(/\s+/g, " ")
    .trim();
}

export function formatAuditLine(fields) {
  const ordered = [
    "event",
    "actor",
    "ts",
    "branch",
    "slug",
    "deps",
    "commit_sha",
    "evidence",
  ];
  const parts = [];
  for (const key of ordered) {
    const value = fields?.[key];
    if (value === undefined || value === null || value === "") continue;
    parts.push(`${key}=${cleanField(value)}`);
  }
  if (!fields?.event || !fields?.actor || !fields?.ts) {
    throw new Error("审计行缺少 event/actor/ts");
  }
  return `${AUDIT_PREFIX} ${parts.join(" | ")}`;
}

export function appendAuditLine(note, line) {
  const paragraph = `<p>${escapeHtml(line)}</p>`;
  const current = String(note ?? "").trim();
  return current ? `${current}\n${paragraph}` : paragraph;
}

export function parseAuditLines(note) {
  const raw = String(note ?? "");
  if (!raw.trim()) return [];
  const lines = [];
  for (const match of raw.matchAll(/<p>\s*\[taskview\]\s*(.*?)<\/p>/gis)) {
    lines.push(`${AUDIT_PREFIX} ${decodeHtml(match[1]).trim()}`);
  }
  if (lines.length === 0) {
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.startsWith(AUDIT_PREFIX)) lines.push(trimmed);
    }
  }
  return lines;
}

export function parseAuditField(line, key) {
  const body = String(line ?? "").replace(/^\[taskview\]\s*/i, "");
  for (const part of body.split("|")) {
    const match = /^\s*([a-z_]+)=(.*)$/i.exec(part);
    if (match && match[1] === key) return match[2].trim();
  }
  return null;
}

export function lastAuditDeps(note) {
  let deps = null;
  for (const line of parseAuditLines(note)) {
    if (parseAuditField(line, "event") !== "deps_declared") continue;
    const raw = parseAuditField(line, "deps");
    deps = !raw || raw === "none" ? [] : parseDependsOn(raw);
  }
  return deps;
}

export function wouldCreateCycle(edges, fromTaskId, toTaskId) {
  if (fromTaskId === toTaskId) return true;
  const adjacency = new Map();
  const add = (from, to) => {
    if (!adjacency.has(from)) adjacency.set(from, []);
    adjacency.get(from).push(to);
  };
  for (const edge of edges) add(Number(edge.fromTaskId), Number(edge.toTaskId));
  add(Number(fromTaskId), Number(toTaskId));
  const stack = [Number(toTaskId)];
  const seen = new Set();
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === Number(fromTaskId)) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const next of adjacency.get(current) ?? []) stack.push(next);
  }
  return false;
}

export function resolveActor(explicit) {
  const value =
    explicit ||
    process.env.TASKVIEW_ACTOR ||
    process.env.USER ||
    process.env.USERNAME ||
    "unknown";
  return cleanField(value) || "unknown";
}

export function resolveNow(explicit) {
  if (explicit) return cleanField(explicit);
  return new Date().toISOString();
}
