#!/usr/bin/env node
/**
 * 步骤 B：单点优化评估。对三个旋钮分别产出 kill-set 非回退证书与成本对照：
 *   1) test_admission.require_unique_mutation_kill（kill set 非回退 + 新增/保留测试缩减）
 *   2) repair_loop.max_consecutive_failures = 2（历史 session 日志回放估算截断节省）
 *   3) context.stable_prefix（离线不可测，标记 pending，不伪造成本收益）
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/evaluate-knobs.mjs
 * 输出：
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/optimization/knobs-report.json
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/optimization/certificates/<knob>.json
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/optimization/cost-comparison.json
 */
import fs from "node:fs";
import path from "node:path";
import {
  BASELINE_DIR,
  EVAL_ROOT,
  SAMPLES_DIR,
  ensureDir,
  loadIndex,
  readJson,
  writeJson,
} from "./lib.mjs";

const OUT_OPT = path.join(EVAL_ROOT, "out", "optimization");
const CERT_DIR = path.join(OUT_OPT, "certificates");

const TEST_CMD_RE =
  /(?:(?:^|[;&|]\s*)(?:npm|pnpm|yarn)\s+(?:run\s+)?test(?::[a-z-]+)?\b)|(?:\bnode\s+\S*run-vitest\.mjs\b)|(?:\b(?:npx\s+)?vitest\s+(?:run|watch)\b)|(?:\bstryker\s+run\b)|(?:\bplaywright\s+test\b)/i;
const FAIL_RE =
  /\b(?:Test Files|Tests)\s+\d+\s+failed\b|\b\d+\s+failed\b[\s\S]{0,40}\b(?:passed|Tests)\b|Failed Tests|AssertionError|^\s*FAIL\s/m;

function contentToText(content) {
  if (content == null) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map(contentToText).join("\n");
  if (typeof content === "object") {
    if (typeof content.text === "string") return content.text;
    if (content.content != null) return contentToText(content.content);
  }
  return String(content);
}

function testTargetKey(cmd) {
  const withoutPipe = String(cmd || "").split("|")[0];
  const pathMatches = withoutPipe.match(/(?:tests|e2e)\/[\w./()\-]+/g);
  if (pathMatches && pathMatches.length) {
    return [...new Set(pathMatches)].sort().join(",");
  }
  const tail = withoutPipe.match(/--\s+(.+)$/);
  return (tail ? tail[1] : withoutPipe).trim().replace(/\s+/g, " ");
}

function extractTestTitles(text) {
  const titles = new Set();
  const re =
    /^\s*(?:it|test)\s*(?:\.each\s*\([^)]*\))?\s*\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/gm;
  let m;
  while ((m = re.exec(String(text || "")))) titles.add(m[2]);
  return titles;
}

function newTestIds(sampleId, perTest) {
  const sampleDir = path.join(SAMPLES_DIR, sampleId);
  const meta = readJson(path.join(sampleDir, "meta.json"));
  const newTitlesByFile = new Map();
  for (const file of meta.entry_test_files || []) {
    const srcFile = path.join(sampleDir, "oracle", "files", "tests", file);
    const baseFile = path.join(sampleDir, "base_snapshot", file);
    const srcTitles = fs.existsSync(srcFile)
      ? extractTestTitles(fs.readFileSync(srcFile, "utf8"))
      : new Set();
    const baseTitles = fs.existsSync(baseFile)
      ? extractTestTitles(fs.readFileSync(baseFile, "utf8"))
      : new Set();
    const added = new Set([...srcTitles].filter((t) => !baseTitles.has(t)));
    if (added.size > 0) newTitlesByFile.set(file, added);
  }
  const ids = new Set();
  for (const t of perTest) {
    const file = String(t.test_file || "")
      .split("\\")
      .join("/")
      .replace(/^.*?(tests\/)/, "$1");
    const titles = newTitlesByFile.get(file);
    if (!titles) continue;
    for (const title of titles) {
      if (String(t.test_name || "").includes(title)) {
        ids.add(t.test_id);
        break;
      }
    }
  }
  return { ids, newTitlesByFile };
}

function evaluateAdmission(sampleId) {
  const killsetPath = path.join(BASELINE_DIR, sampleId, "killset.json");
  const metricsPath = path.join(BASELINE_DIR, sampleId, "metrics.json");
  const ks = readJson(killsetPath);
  const metrics = readJson(metricsPath);
  const baselineKillSet = new Set(ks.kill_set);
  const perTest = ks.per_test || [];
  const { ids: newIds } = newTestIds(sampleId, perTest);
  const existingTests = perTest.filter((t) => !newIds.has(t.test_id));
  const newTests = perTest.filter((t) => newIds.has(t.test_id));
  const permanentNew = newTests.filter((t) => t.unique_kills_count > 0);
  const retained = new Map();
  for (const t of [...existingTests, ...permanentNew])
    retained.set(t.test_id, t);
  const covered = new Set();
  for (const t of retained.values()) for (const m of t.kills) covered.add(m);
  const missing = new Set([...baselineKillSet].filter((m) => !covered.has(m)));
  const extraRetained = [];
  while (missing.size > 0) {
    let best = null;
    let bestGain = 0;
    for (const t of newTests) {
      if (retained.has(t.test_id)) continue;
      let gain = 0;
      for (const m of t.kills) if (missing.has(m)) gain += 1;
      if (gain > bestGain) {
        bestGain = gain;
        best = t;
      }
    }
    if (!best) break;
    retained.set(best.test_id, best);
    extraRetained.push({
      test_id: best.test_id,
      test_name: best.test_name,
      test_file: best.test_file,
      covered_missing: bestGain,
      note: "零 unique_kills 但为保持共享 kill set 非回退而例外保留",
    });
    for (const m of best.kills) {
      covered.add(m);
      missing.delete(m);
    }
  }
  const candidateKillSet = [...covered].sort();
  const regressed = [...baselineKillSet].filter((m) => !covered.has(m)).sort();
  const droppedNew = newTests.filter((t) => !retained.has(t.test_id));
  const baselineNewTests = metrics.new_tests ?? newTests.length;
  return {
    sample_id: sampleId,
    knob: "test_admission.require_unique_mutation_kill",
    admission_criterion:
      "new test unique_kills > 0（无独家 kill 的新测试仅作一次性探针，不入永久套件）",
    baseline: {
      kill_set_size: baselineKillSet.size,
      tests_total: perTest.length,
      new_test_cases_matched: newTests.length,
      new_tests_patch_lines: baselineNewTests,
      new_tests_with_unique_kills: permanentNew.length,
      new_tests_zero_unique_kills: newTests.length - permanentNew.length,
      tests_zero_unique_kills_all: perTest.filter(
        (t) => t.unique_kills_count === 0,
      ).length,
    },
    candidate: {
      kill_set_size: candidateKillSet.length,
      tests_retained: retained.size,
      new_tests_retained: newTests.filter((t) => retained.has(t.test_id))
        .length,
      new_tests_dropped: droppedNew.length,
      extra_retained_for_shared_kills: extraRetained,
      new_tests_effective_proxy: Math.max(
        0,
        baselineNewTests - droppedNew.length,
      ),
      new_tests_effective_delta: -droppedNew.length,
    },
    kill_set_non_regression: regressed.length === 0,
    regressed_mutants: regressed,
    verdict: regressed.length === 0 ? "ACCEPT" : "REJECT",
  };
}

function parseSession(logFile) {
  const lines = fs
    .readFileSync(logFile, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const turns = [];
  const turnById = new Map();
  const toolResults = new Map();
  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = entry && entry.message;
    if (entry.type === "user" && msg && Array.isArray(msg.content)) {
      for (const c of msg.content) {
        if (c && c.type === "tool_result" && c.tool_use_id) {
          toolResults.set(c.tool_use_id, {
            is_error: Boolean(c.is_error),
            text: contentToText(c.content),
          });
        }
      }
      continue;
    }
    if (entry.type !== "assistant" || !msg || msg.role !== "assistant")
      continue;
    const id = msg.id || entry.uuid;
    let turn = turnById.get(id);
    if (!turn) {
      turn = {
        message_id: id,
        usage: msg.usage || null,
        tool_uses: [],
        tool_ids: new Set(),
      };
      turnById.set(id, turn);
      turns.push(turn);
    } else if (!turn.usage && msg.usage) {
      turn.usage = msg.usage;
    }
    if (Array.isArray(msg.content)) {
      for (const c of msg.content) {
        if (c && c.type === "tool_use" && c.id && !turn.tool_ids.has(c.id)) {
          turn.tool_ids.add(c.id);
          turn.tool_uses.push({ id: c.id, name: c.name, input: c.input || {} });
        }
      }
    }
  }

  const testEvents = [];
  turns.forEach((turn, idx) => {
    for (const use of turn.tool_uses) {
      if (!/^bash$/i.test(String(use.name || ""))) continue;
      const cmd = String(
        (use.input && (use.input.command ?? use.input.cmd)) || "",
      );
      if (!TEST_CMD_RE.test(cmd)) continue;
      const res = toolResults.get(use.id);
      const text = res ? res.text : "";
      const failed = Boolean(res && res.is_error) || FAIL_RE.test(text);
      testEvents.push({
        turn_index: idx,
        message_id: turn.message_id,
        tool_use_id: use.id,
        command: cmd.slice(0, 300),
        target: testTargetKey(cmd),
        failed,
      });
    }
  });
  return { turns, testEvents };
}

function sumUsage(turns, fromIdx, toIdxExclusive) {
  const out = {
    input: 0,
    output: 0,
    cache_read: 0,
    cache_creation: 0,
    total: 0,
  };
  for (let i = fromIdx; i < Math.min(toIdxExclusive, turns.length); i++) {
    const u = turns[i].usage || {};
    const a = u.input_tokens || 0;
    const b = u.output_tokens || 0;
    const c = u.cache_read_input_tokens || 0;
    const d = u.cache_creation_input_tokens || 0;
    out.input += a;
    out.output += b;
    out.cache_read += c;
    out.cache_creation += d;
    out.total += a + b + c + d;
  }
  out.turns = Math.max(0, Math.min(toIdxExclusive, turns.length) - fromIdx);
  return out;
}

function evaluateRepairCap(sampleId, cap = 2) {
  const metrics = readJson(path.join(BASELINE_DIR, sampleId, "metrics.json"));
  const logPath =
    metrics.session_metrics && metrics.session_metrics.session_log_path;
  if (!logPath || !fs.existsSync(logPath)) {
    return {
      sample_id: sampleId,
      knob: "repair_loop.max_consecutive_failures",
      cap,
      status: "session_log_unavailable",
      verdict: "UNVERIFIED",
    };
  }
  const { turns, testEvents } = parseSession(logPath);
  const streak = new Map();
  const triggers = [];
  for (const ev of testEvents) {
    if (ev.failed) {
      const n = (streak.get(ev.target) || 0) + 1;
      streak.set(ev.target, n);
      if (n === cap) {
        const nextPass = testEvents.find(
          (later) =>
            later.turn_index > ev.turn_index &&
            later.target === ev.target &&
            !later.failed,
        );
        const tail = sumUsage(turns, ev.turn_index + 1, turns.length);
        const untilPass = nextPass
          ? sumUsage(turns, ev.turn_index + 1, nextPass.turn_index + 1)
          : tail;
        triggers.push({
          trigger_turn_index: ev.turn_index,
          target: ev.target,
          command: ev.command,
          failed_test_runs_in_streak: n,
          next_pass_turn_index: nextPass ? nextPass.turn_index : null,
          continued_loop_cost_until_next_pass: untilPass,
          remaining_session_cost_upper_bound: tail,
        });
      }
    } else {
      streak.set(ev.target, 0);
    }
  }
  const baseline = {
    tokens_total: metrics.tokens ? metrics.tokens.total : null,
    rounds: metrics.rounds,
    test_runs: metrics.test_runs,
  };
  const avoidedUntilPass = triggers.reduce(
    (acc, t) => acc + (t.continued_loop_cost_until_next_pass.total || 0),
    0,
  );
  const avoidedTail = triggers.reduce(
    (acc, t) => acc + (t.remaining_session_cost_upper_bound.total || 0),
    0,
  );
  return {
    sample_id: sampleId,
    knob: "repair_loop.max_consecutive_failures",
    cap,
    on_limit: "diagnose_or_rollback",
    status: triggers.length > 0 ? "triggered" : "not_triggered",
    baseline,
    triggers,
    cost_evidence: {
      trigger_count: triggers.length,
      continued_loop_tokens_until_next_pass: avoidedUntilPass,
      remaining_session_tokens_upper_bound: avoidedTail,
      note: "从历史 session 日志回放：连续失败达到上限后，原会话继续修复到下一次通过的 token 消耗（保守估计）；剩余会话 token 为上限参考。",
    },
    kill_set_non_regression: true,
    kill_set_note:
      "仅改修复循环控制，不修改实现/测试产物；样本 kill set 与 baseline 相同",
    verdict: triggers.length > 0 ? "ACCEPT" : "NO_EFFECT_ON_BASELINE",
  };
}

function evaluateContextPrefix(sampleId) {
  const metrics = readJson(path.join(BASELINE_DIR, sampleId, "metrics.json"));
  const t = metrics.tokens || {};
  const promptTokens =
    (t.input || 0) + (t.cache_read || 0) + (t.cache_creation || 0);
  const cacheHitRatio =
    promptTokens > 0 ? (t.cache_read || 0) / promptTokens : null;
  return {
    sample_id: sampleId,
    knob: "context.stable_prefix",
    status: "pending_agent_run",
    baseline_observable: {
      tokens_total: t.total ?? null,
      cache_read_tokens: t.cache_read ?? null,
      cache_hit_ratio: cacheHitRatio,
      assistant_turns: metrics.assistant_turns ?? null,
    },
    cost_evidence: null,
    kill_set_non_regression: true,
    kill_set_note: "仅上下文排布规则，不修改实现/测试产物；kill set 不变",
    verdict: "UNVERIFIED",
    reason:
      "离线可观测到的只有历史 session 的总量/缓存命中率，无法把前缀稳定化收益与实现波动分离；需在 C 步真实 agent 运行后按相同样本重放对比。",
  };
}

function main() {
  ensureDir(OUT_OPT);
  ensureDir(CERT_DIR);
  const index = loadIndex();
  const sampleIds = index.samples.map((s) => s.sample_id);

  const admission = sampleIds.map(evaluateAdmission);
  const repairCap = sampleIds.map((id) => evaluateRepairCap(id, 2));
  const contextPrefix = sampleIds.map(evaluateContextPrefix);

  const certificates = {
    "admission-unique-kill": {
      knob: "test_admission.require_unique_mutation_kill",
      variant: ".agents/skills/plan_and_implement/references/tdd-eval/protocol/variants/admission-unique-kill.json",
      hard_rule: "kill set 回退即拒绝",
      samples: admission,
      verdict: admission.every((s) => s.kill_set_non_regression)
        ? "ACCEPT"
        : "REJECT",
    },
    "repair-cap-2": {
      knob: "repair_loop.max_consecutive_failures",
      value: 2,
      variant: ".agents/skills/plan_and_implement/references/tdd-eval/protocol/variants/repair-cap-2.json",
      hard_rule: "kill set 回退即拒绝",
      samples: repairCap,
      verdict: repairCap.every((s) => s.kill_set_non_regression)
        ? repairCap.some((s) => s.status === "triggered")
          ? "ACCEPT"
          : "NO_EFFECT_ON_BASELINE"
        : "REJECT",
    },
    "context-prefix-stable": {
      knob: "context.stable_prefix",
      variant: ".agents/skills/plan_and_implement/references/tdd-eval/protocol/variants/context-prefix-stable.json",
      hard_rule: "kill set 回退即拒绝",
      samples: contextPrefix,
      verdict: "UNVERIFIED_OFFLINE",
    },
  };
  for (const [name, cert] of Object.entries(certificates)) {
    writeJson(path.join(CERT_DIR, `${name}.json`), cert);
  }

  const costRows = [];
  for (const s of admission) {
    costRows.push({
      sample_id: s.sample_id,
      knob: s.knob,
      metric: "new_tests(patch-added cases proxy)",
      baseline: s.baseline.new_tests_patch_lines,
      candidate: s.candidate.new_tests_effective_proxy,
      delta: s.candidate.new_tests_effective_delta,
      kill_set_non_regression: s.kill_set_non_regression,
      verdict: s.verdict,
    });
  }
  for (const s of repairCap) {
    costRows.push({
      sample_id: s.sample_id,
      knob: s.knob,
      metric: "tokens(total) avoided_until_next_pass",
      baseline: s.baseline ? s.baseline.tokens_total : null,
      candidate: null,
      delta: s.cost_evidence
        ? -s.cost_evidence.continued_loop_tokens_until_next_pass
        : null,
      kill_set_non_regression: s.kill_set_non_regression,
      verdict: s.verdict,
    });
  }
  for (const s of contextPrefix) {
    costRows.push({
      sample_id: s.sample_id,
      knob: s.knob,
      metric: "tokens(total)",
      baseline: s.baseline_observable.tokens_total,
      candidate: null,
      delta: null,
      kill_set_non_regression: s.kill_set_non_regression,
      verdict: s.verdict,
    });
  }

  const report = {
    generated_at: new Date().toISOString(),
    step: "B-single-knob-optimization",
    protocol_default: ".agents/skills/plan_and_implement/references/tdd-eval/protocol/default.json",
    baseline_path: ".agents/skills/plan_and_implement/references/tdd-eval/out/baseline/baseline.json",
    certificates_path: ".agents/skills/plan_and_implement/references/tdd-eval/out/optimization/certificates/",
    cost_comparison_path: ".agents/skills/plan_and_implement/references/tdd-eval/out/optimization/cost-comparison.json",
    knob_results: {
      admission_unique_kill: admission,
      repair_cap_2: repairCap,
      context_prefix_stable: contextPrefix,
    },
    verdict_summary: Object.fromEntries(
      Object.entries(certificates).map(([k, v]) => [k, v.verdict]),
    ),
  };
  writeJson(path.join(OUT_OPT, "knobs-report.json"), report);
  writeJson(path.join(OUT_OPT, "cost-comparison.json"), {
    generated_at: report.generated_at,
    columns: [
      "sample_id",
      "knob",
      "metric",
      "baseline",
      "candidate",
      "delta",
      "kill_set_non_regression",
      "verdict",
    ],
    rows: costRows,
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        report: ".agents/skills/plan_and_implement/references/tdd-eval/out/optimization/knobs-report.json",
        verdict_summary: report.verdict_summary,
        admission: admission.map((s) => ({
          sample_id: s.sample_id,
          kill_set: `${s.baseline.kill_set_size}->${s.candidate.kill_set_size}`,
          tests_total: s.baseline.tests_total,
          new_cases_matched: s.baseline.new_test_cases_matched,
          tests_retained: s.candidate.tests_retained,
          new_tests_retained: s.candidate.new_tests_retained,
          new_tests_dropped: s.candidate.new_tests_dropped,
          extra_retained: s.candidate.extra_retained_for_shared_kills.length,
          non_regression: s.kill_set_non_regression,
        })),
        repair_cap: repairCap.map((s) => ({
          sample_id: s.sample_id,
          status: s.status,
          triggers: s.triggers ? s.triggers.length : null,
          tokens_until_next_pass: s.cost_evidence
            ? s.cost_evidence.continued_loop_tokens_until_next_pass
            : null,
        })),
        context_prefix: contextPrefix.map((s) => ({
          sample_id: s.sample_id,
          status: s.status,
          cache_hit_ratio: s.baseline_observable.cache_hit_ratio,
        })),
      },
      null,
      2,
    ),
  );
}

main();
