#!/usr/bin/env node
/**
 * 步骤 C-full 矩阵编排：按经济顺序执行样本 × 协议变体，累计总预算并在超限前停止。
 * 所有结果写入 out/step-c/<variant>/<sample>/variant-result.json；
 * 汇总写入 out/optimization/c-full-report.json（out 目录本地忽略）。
 *
 * 用法：
 *   node .../tdd-eval/tools/run-step-c-matrix.mjs \
 *     [--max-budget-usd 3.5] [--timeout-min 12] [--total-budget-usd 15] \
 *     [--only-sample S1,S2] [--skip-sample S3] [--variants C0-current,C4-default] \
 *     [--force] [--retry-failed]
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  EVAL_ROOT,
  REPO_ROOT,
  ensureDir,
  readJson,
  toPosix,
  writeJson,
} from "./lib.mjs";

const TOOLS_DIR = path.join(EVAL_ROOT, "tools");
const OUT_STEP_C = path.join(EVAL_ROOT, "out", "step-c");
const OUT_OPT = path.join(EVAL_ROOT, "out", "optimization");
const RUNNER = path.join(TOOLS_DIR, "run-protocol-variant.mjs");

const PROTOCOLS = {
  "C4-default": path.join(EVAL_ROOT, "protocol", "default.json"),
  "C0-current": path.join(EVAL_ROOT, "protocol", "current-baseline.json"),
  "C3-context-prefix": path.join(
    EVAL_ROOT,
    "protocol",
    "variants",
    "context-prefix-stable.json"
  ),
  "C5-default-no-prefix": path.join(
    EVAL_ROOT,
    "protocol",
    "variants",
    "default-no-prefix.json"
  ),
};

const MATRIX = [
  { variant: "C4-default", sample: "S3-AXY34-calendar-form", tier: "smoke" },
  { variant: "C0-current", sample: "S3-AXY34-calendar-form", tier: "tier1" },
  { variant: "C0-current", sample: "S1-AXY48-background-visual", tier: "tier1" },
  { variant: "C4-default", sample: "S1-AXY48-background-visual", tier: "tier1" },
  { variant: "C0-current", sample: "S2-AXY33-stars-texture", tier: "tier1" },
  { variant: "C4-default", sample: "S2-AXY33-stars-texture", tier: "tier1" },
  {
    variant: "C3-context-prefix",
    sample: "S1-AXY48-background-visual",
    tier: "tier2-context",
  },
  {
    variant: "C3-context-prefix",
    sample: "S2-AXY33-stars-texture",
    tier: "tier2-context",
  },
  {
    variant: "C3-context-prefix",
    sample: "S3-AXY34-calendar-form",
    tier: "tier2-context",
  },
];

const C5_MATRIX = [
  {
    variant: "C5-default-no-prefix",
    sample: "S1-AXY48-background-visual",
    tier: "tier3-rollback-confirm",
  },
  {
    variant: "C5-default-no-prefix",
    sample: "S2-AXY33-stars-texture",
    tier: "tier3-rollback-confirm",
  },
  {
    variant: "C5-default-no-prefix",
    sample: "S3-AXY34-calendar-form",
    tier: "tier3-rollback-confirm",
  },
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      args[k] = v;
    }
  }
  return args;
}

function matchesFilter(value, filter) {
  if (!filter) return true;
  return String(filter)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .some((item) => value === item || value.startsWith(item));
}

function resultPath(variant, sample) {
  return path.join(OUT_STEP_C, variant, sample, "variant-result.json");
}

function readResult(variant, sample) {
  const p = resultPath(variant, sample);
  if (!fs.existsSync(p)) return null;
  try {
    return readJson(p);
  } catch {
    return null;
  }
}

function costOf(result) {
  return Number(
    (result && result.cli && result.cli.result && result.cli.result.total_cost_usd) ||
      0
  );
}

function cliCost(variant, sample) {
  const p = path.join(OUT_STEP_C, variant, sample, "cli-stdout.json");
  if (!fs.existsSync(p)) return 0;
  try {
    const j = readJson(p);
    return Number(j.total_cost_usd || 0);
  } catch {
    return 0;
  }
}

function spentFor(variant, sample) {
  const result = readResult(variant, sample);
  return result ? costOf(result) : cliCost(variant, sample);
}

function tokensOf(result) {
  return result && result.tokens && typeof result.tokens.total === "number"
    ? result.tokens.total
    : 0;
}

function summarizeRun(row, result, extra = {}) {
  const resultCost = costOf(result);
  return {
    ...row,
    result_path: toPosix(
      path.relative(REPO_ROOT, resultPath(row.variant, row.sample))
    ),
    status: result ? result.status : null,
    gate_verdict: result ? result.gate_verdict : null,
    oracle_passed: Boolean(
      result && result.oracle_check && result.oracle_check.passed
    ),
    valid: Boolean(result && result.gate_verdict === "VALID"),
    cost_usd: resultCost || cliCost(row.variant, row.sample),
    tokens_total: tokensOf(result),
    rounds: result ? result.rounds : null,
    new_tests: result ? result.new_tests : null,
    red_evidence: Boolean(result && result.red_evidence),
    mutation_status: result && result.mutation ? result.mutation.status : null,
    kill_set_size:
      result &&
      result.mutation &&
      result.mutation.fixed_universe &&
      result.mutation.fixed_universe.kill_set_size,
    ...extra,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const maxBudgetUsd = Number(args["max-budget-usd"] || 3.5);
  const timeoutMin = Number(args["timeout-min"] || 12);
  const totalBudgetUsd = Number(args["total-budget-usd"] || 15);
  const force = Boolean(args.force);
  const retryFailed = Boolean(args["retry-failed"]);

  const matrix = args["include-c5"] ? [...MATRIX, ...C5_MATRIX] : MATRIX;
  const selected = matrix.filter(
    (r) =>
      matchesFilter(r.sample, args["only-sample"]) &&
      (!args["skip-sample"] || !matchesFilter(r.sample, args["skip-sample"])) &&
      matchesFilter(r.variant, args.variants)
  );

  let spentUsd = 0;
  if (args["plan-only"]) {
    console.log(JSON.stringify({ selected, args }, null, 2));
    return;
  }
  for (const row of [...MATRIX, ...C5_MATRIX]) {
    spentUsd += spentFor(row.variant, row.sample);
  }

  const runs = [];
  let stoppedReason = null;
  for (const row of selected) {
    const existing = readResult(row.variant, row.sample);
    if (existing && !force) {
      const isValid =
        existing.status === "completed" && existing.gate_verdict === "VALID";
      if (isValid || !retryFailed) {
        runs.push(
          summarizeRun(row, existing, {
            action: "reused_existing",
            reason: isValid
              ? "already_valid_use_--force_to_rerun"
              : "existing_failed_use_--retry-failed_or_--force",
          })
        );
        continue;
      }
    }

    if (stoppedReason) {
      runs.push(summarizeRun(row, existing, { action: "not_started", reason: stoppedReason }));
      continue;
    }
    if (spentUsd + maxBudgetUsd > totalBudgetUsd) {
      stoppedReason = `total_budget_guard: spent=${spentUsd.toFixed(4)} + max=${maxBudgetUsd} > cap=${totalBudgetUsd}`;
      runs.push(summarizeRun(row, existing, { action: "not_started", reason: stoppedReason }));
      continue;
    }

    const protocolPath = PROTOCOLS[row.variant];
    ensureDir(path.dirname(resultPath(row.variant, row.sample)));
    const startedAt = Date.now();
    const res = spawnSync(
      process.execPath,
      [
        RUNNER,
        "--sample",
        row.sample,
        "--protocol",
        protocolPath,
        "--variant",
        row.variant,
        "--max-budget-usd",
        String(maxBudgetUsd),
        "--timeout-min",
        String(timeoutMin),
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        timeout: (timeoutMin + 30) * 60 * 1000,
        maxBuffer: 200 * 1024 * 1024,
      }
    );
    const result = readResult(row.variant, row.sample);
    const cost = result ? costOf(result) : cliCost(row.variant, row.sample);
    spentUsd += cost;
    runs.push(
      summarizeRun(row, result, {
        action: "executed",
        duration_ms: Date.now() - startedAt,
        runner_exit_code: res.status,
        runner_error: res.error ? String(res.error.message || res.error) : null,
        runner_output_tail: res.status === 0 ? undefined : String(res.output || "").slice(-1200),
      })
    );
    if (res.error && /ETIMEDOUT/i.test(String(res.error))) {
      stoppedReason = "matrix_runner_timeout";
    }
  }

  const report = {
    generated_at: new Date().toISOString(),
    matrix: "C-full",
    budget: {
      max_budget_usd_per_run: maxBudgetUsd,
      timeout_min_per_run: timeoutMin,
      total_budget_usd: totalBudgetUsd,
      spent_usd: Number(spentUsd.toFixed(6)),
    },
    stopped_reason: stoppedReason,
    runs,
    summary: {
      executed: runs.filter((r) => r.action === "executed").length,
      reused_existing: runs.filter((r) => r.action === "reused_existing").length,
      evaluated: runs.filter((r) => r.action === "executed" || r.action === "reused_existing").length,
      not_started: runs.filter((r) => r.action === "not_started").length,
      valid: runs.filter((r) => r.valid).length,
      oracle_passed: runs.filter((r) => r.oracle_passed).length,
      total_cost_usd: Number(spentUsd.toFixed(6)),
    },
  };
  const reportPath = path.join(OUT_OPT, "c-full-report.json");
  writeJson(reportPath, report);
  console.log(JSON.stringify(report, null, 2));
}

main();