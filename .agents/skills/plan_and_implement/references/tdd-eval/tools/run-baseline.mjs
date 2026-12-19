#!/usr/bin/env node
/**
 * 一条命令跑通样本任务库并生成 baseline 对照 JSON。
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-baseline.mjs [--samples S1,S2,S3] [--skip-mutation] [--keep-work]
 *
 * 输出：
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/baseline/baseline.json
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/baseline/<sample-id>/metrics.json
 *   .agents/skills/plan_and_implement/references/tdd-eval/out/baseline/<sample-id>/killset.json
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BASELINE_DIR,
  ensureDir,
  loadIndex,
  readJson,
  relFromRepo,
  run,
  writeJson,
} from "./lib.mjs";
import { runSample } from "./run-sample.mjs";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      out[k] = v;
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const index = loadIndex();
  const wanted = args.samples
    ? String(args.samples)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : index.samples.map((s) => s.sample_id);
  const opts = {
    skipMutation: Boolean(args["skip-mutation"]),
    keepWork: Boolean(args["keep-work"]),
  };

  ensureDir(BASELINE_DIR);
  const rows = [];
  for (const sampleId of wanted) {
    const record = runSample(sampleId, opts);
    const killsetPath = path.join(BASELINE_DIR, sampleId, "killset.json");
    let killsetSummary = null;
    let killsetRel = null;
    if (!opts.skipMutation) {
      try {
        const ks = readJson(killsetPath);
        killsetSummary = ks.summary;
        killsetRel = relFromRepo(killsetPath);
      } catch {
        killsetSummary = null;
      }
    }
    rows.push({
      sample_id: record.sample_id,
      kind: record.kind,
      title: record.title,
      base_commit: record.base_commit,
      source_commit: record.source_commit,
      tokens: record.tokens,
      rounds: record.rounds,
      repair_rounds: record.repair_rounds,
      assistant_turns: record.assistant_turns,
      tool_calls: record.tool_calls,
      test_runs: record.test_runs,
      failed_test_runs: record.failed_test_runs,
      new_tests: record.new_tests,
      test_file_delta: record.test_file_delta,
      verification: {
        red_ok: record.verification.red.ok,
        green_ok: record.verification.green.ok,
      },
      killset_summary: killsetSummary,
      killset_path: killsetRel,
      metrics_path: record.paths.metrics_out,
      paths: record.paths,
    });
  }

  const totals = {
    tokens: {
      input: 0,
      output: 0,
      cache_read: 0,
      cache_creation: 0,
      total: 0,
    },
    rounds: 0,
    repair_rounds: 0,
    new_tests: 0,
    kills_set_size: 0,
    mutants_total: 0,
    mutants_killed: 0,
  };
  for (const r of rows) {
    if (r.tokens) {
      for (const k of Object.keys(totals.tokens)) {
        totals.tokens[k] += r.tokens[k] || 0;
      }
    }
    totals.rounds += r.rounds || 0;
    totals.repair_rounds += r.repair_rounds || 0;
    totals.new_tests += r.new_tests || 0;
    if (r.killset_summary) {
      totals.kills_set_size += r.killset_summary.kill_set_size || 0;
      totals.mutants_total += r.killset_summary.total_mutants || 0;
      totals.mutants_killed += r.killset_summary.killed || 0;
    }
  }

  const baseline = {
    generated_at: new Date().toISOString(),
    metric_scope: {
      tokens:
        "本地 AI session 日志（历史 TDD 会话），去重 assistant message.id 累加",
      rounds: "修复轮次 = 测试命令失败次数（failed_test_runs）",
      new_tests: "oracle/tests.patch 新增的 it/test 用例数",
      test_file_delta: "测试文件变更数（added/modified/deleted）",
      kill_set:
        "对样本变更范围运行 Stryker（coverageAnalysis=perTest），per-test kill set 与 unique_kills 见各样本 killset.json",
      hard_rule: "kill set 回退即拒绝（compare-killset.mjs）",
    },
    comparison: {
      columns: [
        "sample_id",
        "kind",
        "tokens.total",
        "rounds",
        "new_tests",
        "test_files_delta",
        "kill_set_size",
        "unique_kill_mutants",
      ],
      rows: rows.map((r) => ({
        sample_id: r.sample_id,
        kind: r.kind,
        "tokens.total": r.tokens ? r.tokens.total : null,
        rounds: r.rounds,
        new_tests: r.new_tests,
        test_files_delta:
          (r.test_file_delta && r.test_file_delta.total_changed) || 0,
        kill_set_size: r.killset_summary
          ? r.killset_summary.kill_set_size
          : null,
        unique_kill_mutants: r.killset_summary
          ? r.killset_summary.unique_kill_mutants
          : null,
      })),
    },
    totals,
    samples: rows,
  };
  const baselinePath = path.join(BASELINE_DIR, "baseline.json");
  writeJson(baselinePath, baseline);

  // 自检：对每个样本跑 compare-killset（baseline vs baseline，应 ACCEPT）
  const compareScript = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "compare-killset.mjs",
  );
  const selfCompare = [];
  if (!opts.skipMutation) {
    for (const r of rows) {
      const metricsAbs = path.join(BASELINE_DIR, r.sample_id, "metrics.json");
      const outFile = path.join(BASELINE_DIR, r.sample_id, "self-compare.json");
      const cres = run(
        process.execPath,
        [compareScript, metricsAbs, metricsAbs, "--out", outFile],
        { timeout: 60000 },
      );
      selfCompare.push({
        sample_id: r.sample_id,
        exit_code: cres.status,
        out: relFromRepo(outFile),
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: rows.every((r) => r.verification.red_ok && r.verification.green_ok),
        baseline: relFromRepo(baselinePath),
        samples: rows.map((r) => ({
          sample_id: r.sample_id,
          tokens_total: r.tokens ? r.tokens.total : null,
          rounds: r.rounds,
          new_tests: r.new_tests,
          kill_set_size: r.killset_summary
            ? r.killset_summary.kill_set_size
            : null,
          unique_kill_mutants: r.killset_summary
            ? r.killset_summary.unique_kill_mutants
            : null,
          red_ok: r.verification.red_ok,
          green_ok: r.verification.green_ok,
        })),
        totals,
        self_compare: selfCompare,
      },
      null,
      2,
    ),
  );
}

main();
