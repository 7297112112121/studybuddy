#!/usr/bin/env node
// ai-state 自验收(纯函数,不触碰 git/网络):
//   1. 1000 条事件(999 任务全生命周期 + 1 个 pending)重放出唯一 pending;
//   2. 单任务轨迹完整可重放;
//   3. seq 单调、乱序输入折叠结果不变(append-only 不依赖物理行序);
//   4. 非法翻转(跳态/重复登记)被拒;
//   5. 月分片命名正确;坏行与缺/多字段报出分片与行号;
//   6. deps_declared 侧记事件:不改状态折叠、last-wins、任意状态可声明(未知任务拒)、readyQueue 判定与退化。
// 运行:node scripts/ai-state/self-check.mjs,失败退出非零。
import assert from "node:assert/strict";
import {
  buildEvent,
  depsMap,
  encodeDeps,
  eventLine,
  foldState,
  nextSeq,
  nextTaskId,
  parseEventsFile,
  pendingTasks,
  readyQueue,
  shardFor,
  traceEvents,
  validateTransition,
} from "./core.mjs";

// 构造 999 个全生命周期 AXY 任务 + FIX/DOC 全生命周期任务 + 1 个 pending
function buildFixture() {
  const events = [];
  let seq = 0;
  const add = (input) => {
    seq += 1;
    events.push(buildEvent(input, seq, "2026-12-15T08:00:00.000Z"));
  };
  for (let i = 1; i <= 999; i++) {
    const task_id = `AXY-${1000 + i}`;
    add({ task_id, type: "task_registered", actor: "register-ci" });
    add({
      task_id,
      type: "admitted",
      commit_sha: `f${i}`.padEnd(41, "0"),
      evidence_hash: `e${i}`.padEnd(64, "0"),
      actor: "admit-ci",
    });
    add({
      task_id,
      type: "exited",
      commit_sha: `a${i}`.padEnd(41, "0"),
      actor: "exit-ci",
    });
  }
  // 多前缀(FIX/DOC)全生命周期:验证 TYPE-N 全类型可进事件流
  for (const task_id of ["FIX-1", "DOC-2"]) {
    add({ task_id, type: "task_registered", actor: "register-ci" });
    add({
      task_id,
      type: "admitted",
      commit_sha: "b".repeat(40),
      evidence_hash: "d".repeat(64),
      actor: "admit-ci",
    });
    add({
      task_id,
      type: "exited",
      commit_sha: "c".repeat(40),
      actor: "exit-ci",
    });
  }
  add({ task_id: "AXY-2000", type: "task_registered", actor: "register-ci" });
  return events;
}

const events = buildFixture();

// 1. 唯一 pending
const pending = pendingTasks(events);
assert.equal(pending.length, 1, `应恰有 1 个 pending,实际 ${pending.length}`);
assert.equal(pending[0], "AXY-2000");
console.log(`PASS 1  1000 条事件重放出唯一 pending:${pending[0]}`);

// 2. 轨迹完整可重放:AXY-1500 走 pending -> admitted -> exited
const trace = traceEvents(events, "AXY-1500");
assert.equal(trace.length, 3);
assert.deepEqual(
  trace.map((e) => e.to_state),
  ["pending", "admitted", "exited"],
);
assert.equal(trace[1].commit_sha, `f500`.padEnd(41, "0"));
const traceFix = traceEvents(events, "FIX-1");
assert.deepEqual(
  traceFix.map((e) => e.to_state),
  ["pending", "admitted", "exited"],
);
console.log(
  "PASS 2  单任务轨迹完整重放(pending->admitted->exited,含 FIX 前缀)",
);

// 3. 乱序输入折叠不变;seq 全局单调;编号真源 max+1 与语法防线
assert.deepEqual(
  [...foldState([...events].reverse()).entries()].sort(),
  [...foldState(events).entries()].sort(),
);
assert.equal(nextSeq(events), 3005);
assert.equal(nextTaskId(events, "AXY"), "AXY-2001");
assert.equal(nextTaskId(events, "FIX"), "FIX-2");
assert.equal(nextTaskId(events, "DOC"), "DOC-3");
assert.equal(nextTaskId([], "CI"), "CI-1");
assert.throws(() => nextTaskId(events, "FEATURE"), /非法编号前缀/);
assert.throws(
  () =>
    buildEvent(
      { task_id: "FEATURE-1", type: "task_registered" },
      1,
      "2026-12-15T08:00:00.000Z",
    ),
  /TYPE-N/,
);
console.log(
  "PASS 3  乱序折叠结果不变,seq 单调递增,next-id 重放 max+1,TYPE-N 语法防线",
);

// 4. 非法翻转被拒:跳态(pending 直跳 exited / 已退出再 admitted)、重复登记
assert.throws(() =>
  validateTransition(
    events,
    buildEvent(
      { task_id: "AXY-2000", type: "exited" },
      2999,
      "2026-12-15T09:00:00.000Z",
    ),
  ),
);
assert.throws(() =>
  validateTransition(
    events,
    buildEvent(
      { task_id: "AXY-1500", type: "admitted" },
      2999,
      "2026-12-15T09:00:00.000Z",
    ),
  ),
);
assert.throws(() =>
  validateTransition(
    events,
    buildEvent(
      { task_id: "AXY-1500", type: "task_registered" },
      2999,
      "2026-12-15T09:00:00.000Z",
    ),
  ),
);
assert.doesNotThrow(() =>
  validateTransition(
    events,
    buildEvent(
      {
        task_id: "AXY-2000",
        type: "admitted",
        commit_sha: "x",
        evidence_hash: "y",
      },
      2999,
      "2026-12-15T09:00:00.000Z",
    ),
  ),
);
console.log("PASS 4  跳态与重复登记被状态机拒绝");

// 5. 分片命名与解析防线
assert.equal(shardFor("2026-12-15T08:00:00.000Z"), "events/2026-12.jsonl");
const text = `${events.slice(0, 2).map(eventLine).join("\n")}\n`;
assert.equal(parseEventsFile("events/2026-12.jsonl", text).length, 2);
assert.throws(
  () => parseEventsFile("events/2026-12.jsonl", "not-json\n"),
  /events\/2026-12\.jsonl:1/,
);
assert.throws(
  () => parseEventsFile("events/2026-12.jsonl", '{"seq":1}\n'),
  /缺字段/,
);
assert.throws(
  () =>
    parseEventsFile(
      "events/2026-12.jsonl",
      `${JSON.stringify({ ...events[0], extra: 1 })}\n`,
    ),
  /多余字段/,
);
assert.throws(
  () =>
    parseEventsFile(
      "events/2026-12.jsonl",
      `${JSON.stringify({ ...events[0], from_state: "pending" })}\n`,
    ),
  /不符/,
);
console.log("PASS 5  月分片命名与解析防线(坏行/缺字段/多字段/状态不符)");

// 6. deps_declared 侧记事件与 ready 队列
function buildDepsFixture() {
  const events = [];
  let seq = 0;
  const add = (input) => {
    seq += 1;
    events.push(buildEvent(input, seq, "2026-12-15T08:00:00.000Z"));
  };
  add({ task_id: "AXY-1", type: "task_registered" });
  add({
    task_id: "AXY-1",
    type: "deps_declared",
    stage: "AXY-3,AXY-2",
    actor: "register-ci",
  });
  add({ task_id: "AXY-2", type: "task_registered" });
  add({ task_id: "AXY-2", type: "admitted", actor: "admit-ci" });
  add({
    task_id: "AXY-2",
    type: "deps_declared",
    stage: "AXY-3",
    actor: "register-ci",
  });
  add({ task_id: "AXY-3", type: "task_registered" });
  // last-wins:AXY-1 重声明覆盖首次清单
  add({
    task_id: "AXY-1",
    type: "deps_declared",
    stage: "AXY-3",
    actor: "register-ci",
  });
  return events;
}
const depEvents = buildDepsFixture();
assert.deepEqual(depsMap(depEvents).get("AXY-1"), ["AXY-3"]);
// 非翻转型不改状态折叠:AXY-1 仍 pending,AXY-2 仍 admitted
assert.equal(foldState(depEvents).get("AXY-1"), "pending");
assert.equal(foldState(depEvents).get("AXY-2"), "admitted");
assert.equal(pendingTasks(depEvents).join(","), "AXY-1,AXY-3");
// 任意状态可声明(admitted 侧已过校验),未知任务拒
assert.doesNotThrow(() =>
  validateTransition(
    depEvents,
    buildEvent(
      { task_id: "AXY-2", type: "deps_declared", stage: "AXY-3" },
      99,
      "2026-12-15T08:00:00.000Z",
    ),
  ),
);
assert.throws(
  () =>
    validateTransition(
      depEvents,
      buildEvent(
        { task_id: "CHORE-9", type: "deps_declared", stage: "AXY-3" },
        99,
        "2026-12-15T08:00:00.000Z",
      ),
    ),
  /缺前置登记/,
);
// 写入侧清单防线:空清单/非法编号/自依赖
assert.throws(() => encodeDeps([""], "AXY-1"), /清单为空/);
assert.throws(() => encodeDeps(["feature-1"], "AXY-1"), /非法依赖编号/);
assert.throws(() => encodeDeps(["AXY-1"], "AXY-1"), /自依赖/);
// ready 队列只收 pending:AXY-1 阻塞于 AXY-3(pending);AXY-2 已 admitted 不入队;AXY-3 无 deps 退化可准入
assert.deepEqual(readyQueue(depEvents), [
  {
    task_id: "AXY-1",
    deps: ["AXY-3"],
    blockers: ["AXY-3(pending)"],
    admissible: false,
  },
  { task_id: "AXY-3", deps: [], blockers: [], admissible: true },
]);
// 侧记事件解析往返:合法行通过,from/to 被改写为翻转态即拒
const depEv = buildEvent(
  { task_id: "AXY-1", type: "deps_declared", stage: "AXY-3" },
  99,
  "2026-12-15T08:00:00.000Z",
);
assert.equal(
  parseEventsFile("events/2026-12.jsonl", `${eventLine(depEv)}\n`).length,
  1,
);
assert.throws(
  () =>
    parseEventsFile(
      "events/2026-12.jsonl",
      `${JSON.stringify({ ...depEv, from_state: "pending", to_state: "pending" })}\n`,
    ),
  /不符/,
);
console.log(
  "PASS 6  deps_declared 侧记(last-wins/不改折叠/任意状态可声明/清单防线)与 readyQueue 判定、退化",
);

console.log("自验收全部通过");
