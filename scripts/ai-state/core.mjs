// ai-state 事件流核心(纯函数,零依赖):schema 校验、状态机、折叠与分片。
// 事件流纪律:append-only JSONL、CI/门禁唯一写入者、AI 与开发者只读重放。
// 详见 docs/dev/ai-state.md 与 docs/dev/adr/0045-ai-state-event-stream.md。

// 事件类型与状态翻转真值表(task_registered: null→pending 等)
// deps_declared 为非翻转型侧记事件(from/to 为 null,不改任务状态):依赖真源迁移事件,
// deps 清单存 stage 字段(逗号分隔 TYPE-N),append-only last-wins,详见 docs/dev/ai-state.md
export const EVENT_TYPES = {
  task_registered: { from: null, to: "pending" },
  admitted: { from: "pending", to: "admitted" },
  exited: { from: "admitted", to: "exited" },
  deps_declared: { from: null, to: null },
};

// 事件字段(固定 10 项,多缺皆拒)
export const EVENT_FIELDS = [
  "seq",
  "task_id",
  "type",
  "from_state",
  "to_state",
  "stage",
  "commit_sha",
  "evidence_hash",
  "ts",
  "actor",
];

// 任务标识:TYPE-N,全类型进事件流(AXY=feat 故事;FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI 对应同名分支类型;dependabot 不编号不进事件流)
export const ID_PREFIXES = [
  "AXY",
  "FIX",
  "REF",
  "PERF",
  "CHORE",
  "DOC",
  "SKILL",
  "CI",
  "UI",
];
export const TASK_ID_RE = /^(AXY|FIX|REF|PERF|CHORE|DOC|SKILL|CI|UI)-\d+$/;
// 月分片文件名:events/YYYY-MM.jsonl
export const SHARD_FILE_RE = /^events\/\d{4}-\d{2}\.jsonl$/;

// 解析单个分片文本 → 事件数组;坏行即抛,报出分片与行号(append-only,坏行不可改,须人工处置)
export function parseEventsFile(file, text) {
  const events = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "") continue;
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      throw new Error(`事件流损坏:${file}:${i + 1} 非 JSON 行:${e.message}`);
    }
    events.push(normalizeEvent(file, i + 1, obj));
  }
  return events;
}

function normalizeEvent(file, lineNo, obj) {
  for (const f of EVENT_FIELDS) {
    if (!(f in obj)) {
      throw new Error(`事件流损坏:${file}:${lineNo} 缺字段 ${f}`);
    }
  }
  const extra = Object.keys(obj).filter((k) => !EVENT_FIELDS.includes(k));
  if (extra.length) {
    throw new Error(`事件流损坏:${file}:${lineNo} 多余字段 ${extra.join(",")}`);
  }
  const spec = EVENT_TYPES[obj.type];
  if (!spec) {
    throw new Error(`事件流损坏:${file}:${lineNo} 未知事件类型 ${obj.type}`);
  }
  if (obj.from_state !== spec.from || obj.to_state !== spec.to) {
    throw new Error(
      `事件流损坏:${file}:${lineNo} 类型 ${obj.type} 与状态翻转 ${obj.from_state}->${obj.to_state} 不符`,
    );
  }
  if (!TASK_ID_RE.test(obj.task_id)) {
    throw new Error(
      `事件流损坏:${file}:${lineNo} task_id 必须形如 TYPE-N(${ID_PREFIXES.join("/")}):${obj.task_id}`,
    );
  }
  if (!Number.isInteger(obj.seq) || obj.seq < 1) {
    throw new Error(`事件流损坏:${file}:${lineNo} seq 必须为正整数`);
  }
  if (Number.isNaN(Date.parse(obj.ts))) {
    throw new Error(`事件流损坏:${file}:${lineNo} ts 非法:${obj.ts}`);
  }
  return obj;
}

// 非翻转型事件判定(to_state 为 null:不参与状态折叠)
export function isTransition(type) {
  const spec = EVENT_TYPES[type];
  return !!spec && spec.to !== null;
}

// seq 全局单调递增:下一事件 seq = max(现有)+1;空流从 1 起
export function nextSeq(events) {
  return events.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
}

// 按 seq 排序副本(写入时天然有序,重放防御乱序读取)
export function sortedEvents(events) {
  return [...events].sort((a, b) => a.seq - b.seq);
}

// 编号分配真源:重放取该类型前缀现有最大编号 +1(建树前分配,登记由状态机防重兜底)
export function nextTaskId(events, prefix) {
  if (!ID_PREFIXES.includes(prefix)) {
    throw new Error(`非法编号前缀 ${prefix}(可用:${ID_PREFIXES.join("/")})`);
  }
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  const max = events.reduce(
    (m, e) =>
      Math.max(
        m,
        re.test(e.task_id) ? Number(e.task_id.slice(prefix.length + 1)) : 0,
      ),
    0,
  );
  return `${prefix}-${max + 1}`;
}

// 折叠当前状态:对每个 task_id 取按 seq 顺序最后一条翻转型事件的 to_state(非翻转型侧记跳过)
export function foldState(events) {
  const state = new Map();
  for (const e of sortedEvents(events)) {
    if (!isTransition(e.type)) continue;
    state.set(e.task_id, e.to_state);
  }
  return state;
}

// 待准入任务:to_state == pending,按登记先后(seq 首条)排序
export function pendingTasks(events) {
  const state = foldState(events);
  const firstSeq = new Map();
  for (const e of sortedEvents(events)) {
    if (!firstSeq.has(e.task_id)) firstSeq.set(e.task_id, e.seq);
  }
  return [...state.entries()]
    .filter(([, s]) => s === "pending")
    .sort((a, b) => firstSeq.get(a[0]) - firstSeq.get(b[0]))
    .map(([tid]) => tid);
}

// deps 清单编解码:stage 字段承载逗号分隔 TYPE-N(不改十字段契约);写入侧严格校验
export function encodeDeps(deps, selfTaskId) {
  const list = deps.map((d) => d.trim()).filter(Boolean);
  if (!list.length) throw new Error("deps 清单为空");
  for (const d of list) {
    if (!TASK_ID_RE.test(d)) {
      throw new Error(`非法依赖编号 ${d}(须 TYPE-N)`);
    }
    if (d === selfTaskId) {
      throw new Error(`自依赖非法:${d}`);
    }
  }
  return [...new Set(list)].join(",");
}

export function decodeDeps(stage) {
  return stage
    ? stage
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean)
    : [];
}

// deps 真源:last-wins,每任务取最后一条 deps_declared 的 stage 清单
export function depsMap(events) {
  const deps = new Map();
  for (const e of sortedEvents(events)) {
    if (e.type === "deps_declared") deps.set(e.task_id, decodeDeps(e.stage));
  }
  return deps;
}

// 可准入队列:pending 任务按 deps 图判定——上游全部 exited 才可准入;
// 无 deps_declared 的任务退化为可准入(带退化标记),阻塞任务附阻塞原因
export function readyQueue(events) {
  const state = foldState(events);
  const deps = depsMap(events);
  return pendingTasks(events).map((tid) => {
    const list = deps.get(tid) ?? [];
    const blockers = list
      .filter((d) => state.get(d) !== "exited")
      .map((d) => (state.has(d) ? `${d}(${state.get(d)})` : `${d}(无记录)`));
    return {
      task_id: tid,
      deps: list,
      blockers,
      admissible: blockers.length === 0,
    };
  });
}

// 单任务完整轨迹(按 seq 顺序)
export function traceEvents(events, taskId) {
  return sortedEvents(events).filter((e) => e.task_id === taskId);
}

// 追加前校验:与该 task_id 的当前状态比对,非法翻转(重复登记/跳态)即拒
// 非翻转型事件(deps_declared)不走状态翻转校验,仅要求任务已有登记(任意状态可声明依赖)
export function validateTransition(events, newEvent) {
  const current = foldState(events).get(newEvent.task_id);
  const spec = EVENT_TYPES[newEvent.type];
  if (!spec) throw new Error(`未知事件类型 ${newEvent.type}`);
  if (!isTransition(newEvent.type)) {
    if (!foldState(events).has(newEvent.task_id)) {
      throw new Error(`非翻转型事件缺前置登记:${newEvent.task_id} 不在事件流`);
    }
    return;
  }
  if (spec.from !== (current ?? null)) {
    throw new Error(
      `非法状态翻转 ${newEvent.type}:${current ?? "无记录"} 不能翻转 ${spec.from ?? "null"}->${spec.to}`,
    );
  }
}

// 写入时刻 → 月分片路径
export function shardFor(ts) {
  return `events/${ts.slice(0, 7)}.jsonl`;
}

// 规范化新事件:固定 10 字段顺序,缺省字段补空串
export function buildEvent(input, seq, ts) {
  if (!TASK_ID_RE.test(input.task_id)) {
    throw new Error(
      `task_id 必须形如 TYPE-N(${ID_PREFIXES.join("/")}):${input.task_id}`,
    );
  }
  const spec = EVENT_TYPES[input.type];
  if (!spec) throw new Error(`未知事件类型 ${input.type}`);
  const event = {
    seq,
    task_id: input.task_id,
    type: input.type,
    from_state: spec.from,
    to_state: spec.to,
    stage: input.stage ?? "",
    commit_sha: input.commit_sha ?? "",
    evidence_hash: input.evidence_hash ?? "",
    ts,
    actor: input.actor ?? "ci",
  };
  return event;
}

// 事件行(单行 JSON,不带换行)
export function eventLine(event) {
  return JSON.stringify(event);
}
