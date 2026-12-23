#!/usr/bin/env node
// TaskView 任务管理纯函数自检(不触碰网络与真实任务数据)。

import assert from "node:assert/strict";
import { parseEnvContent } from "./config.mjs";
import {
  appendAuditLine,
  computeNextId,
  formatAuditLine,
  formatTitle,
  lastAuditDeps,
  parseAuditField,
  parseAuditLines,
  parseDependsOn,
  parseTaskId,
  parseTitle,
  transitionState,
  wouldCreateCycle,
} from "./core.mjs";

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  [PASS] ${name}\n`);
  } catch (error) {
    process.stdout.write(`  [FAIL] ${name}: ${error?.message ?? error}\n`);
    process.exitCode = 1;
  }
}

process.stdout.write("TaskView 自检:\n");

check("parseTaskId 合法编号", () => {
  assert.deepEqual(parseTaskId("AXY-68"), {
    taskId: "AXY-68",
    type: "AXY",
    number: 68,
  });
  assert.deepEqual(parseTaskId("FIX-1"), {
    taskId: "FIX-1",
    type: "FIX",
    number: 1,
  });
});

check("parseTaskId 非法编号拒绝", () => {
  for (const value of ["axy-1", "XYZ-1", "AXY-0", "AXY", "AXY-01", ""]) {
    assert.throws(() => parseTaskId(value));
  }
});

check("格式与解析任务标题", () => {
  assert.equal(
    formatTitle("CHORE-15", "taskview-migration"),
    "[CHORE-15] taskview-migration",
  );
  assert.deepEqual(parseTitle("[CHORE-15] taskview-migration"), {
    taskId: "CHORE-15",
    type: "CHORE",
    number: 15,
    slug: "taskview-migration",
    title: "[CHORE-15] taskview-migration",
  });
  assert.equal(parseTitle("普通任务"), null);
  assert.throws(() => formatTitle("CHORE-15", "has space"));
});

check("依赖清单解析与去重", () => {
  assert.equal(parseDependsOn(undefined), null);
  assert.deepEqual(parseDependsOn(""), []);
  assert.deepEqual(parseDependsOn(" AXY-1, FIX-2,AXY-1 "), ["AXY-1", "FIX-2"]);
  assert.throws(() => parseDependsOn("AXY-1,"));
  assert.throws(() => parseDependsOn("FIX-X"));
});

check("状态机合法流转与幂等", () => {
  assert.deepEqual(transitionState("pending", "admitted"), {
    ok: true,
    changed: true,
    state: "admitted",
  });
  assert.deepEqual(transitionState("admitted", "exited"), {
    ok: true,
    changed: true,
    state: "exited",
  });
  assert.deepEqual(transitionState("pending", "pending"), {
    ok: true,
    changed: false,
    state: "pending",
  });
  assert.equal(transitionState("pending", "exited").ok, false);
  assert.equal(transitionState("admitted", "pending").ok, false);
  assert.equal(transitionState("exited", "admitted").ok, false);
});

check("编号基线防撞号", () => {
  const baseline = { AXY: 67, FIX: 20, PERF: 0 };
  assert.equal(computeNextId("AXY", [], baseline), "AXY-68");
  assert.equal(computeNextId("AXY", ["[AXY-70] newer"], baseline), "AXY-71");
  assert.equal(
    computeNextId("FIX", [{ type: "FIX", number: 22 }], baseline),
    "FIX-23",
  );
  assert.equal(computeNextId("PERF", [], baseline), "PERF-1");
  assert.throws(() => computeNextId("PERF", [], { PERF: -1 }));
});

check("审计行追加、转义与解析", () => {
  let note = "<p>已有说明</p>";
  const line = formatAuditLine({
    event: "registered",
    actor: "海渝",
    ts: "2026-12-24T00:00:00.000Z",
    branch: "chore/CHORE-15-taskview",
    slug: "taskview",
    deps: "AXY-1,FIX-2",
  });
  note = appendAuditLine(note, line);
  const special = appendAuditLine(
    note,
    formatAuditLine({
      event: "deps_declared",
      actor: "a<b>&",
      ts: "t",
      deps: "none",
    }),
  );
  const lines = parseAuditLines(special);
  assert.equal(lines.length, 2);
  assert.equal(parseAuditField(lines[0], "event"), "registered");
  assert.equal(parseAuditField(lines[0], "deps"), "AXY-1,FIX-2");
  assert.equal(parseAuditField(lines[1], "actor"), "a<b>&");
  assert.deepEqual(lastAuditDeps(special), []);
  const third = appendAuditLine(
    special,
    formatAuditLine({
      event: "deps_declared",
      actor: "x",
      ts: "t2",
      deps: "DOC-3",
    }),
  );
  assert.deepEqual(lastAuditDeps(third), ["DOC-3"]);
});

check("审计字段清理竖线与换行", () => {
  const line = formatAuditLine({
    event: "admitted",
    actor: "a|b\nc",
    ts: "t",
    evidence: "PR #1",
  });
  assert.equal(parseAuditField(line, "actor"), "a/b c");
});

check("循环依赖检测", () => {
  const edges = [{ fromTaskId: 1, toTaskId: 2 }];
  assert.equal(wouldCreateCycle(edges, 2, 1), true);
  assert.equal(wouldCreateCycle(edges, 1, 1), true);
  assert.equal(wouldCreateCycle(edges, 2, 3), false);
});

check("本机 env 文件解析", () => {
  const parsed = parseEnvContent(
    "# comment\nTASKVIEW_URL=http://127.0.0.1:4501\nexport TASKVIEW_API_TOKEN='secret'\nEMPTY=\n",
  );
  assert.deepEqual(parsed, {
    TASKVIEW_URL: "http://127.0.0.1:4501",
    TASKVIEW_API_TOKEN: "secret",
    EMPTY: "",
  });
});

if (process.exitCode) {
  process.stdout.write("自检失败\n");
} else {
  process.stdout.write(`自检全过(${passed} 项)\n`);
}
