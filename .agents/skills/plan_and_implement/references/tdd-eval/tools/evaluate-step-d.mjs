#!/usr/bin/env node
/**
 * 步骤 D 收敛评估：汇总 C-full 的固定 universe kill-set 证书与成本，
 * 按「三样本 oracle 通过 + 固定 universe kill set 非回退 + cost_per_kill 下降 ≥10%」
 * 逐轮判定，输出协议决策与回滚建议。
 *
 * 输入：out/step-c/<variant>/<sample>/variant-result.json
 * 输出：out/optimization/step-d-report.json、out/optimization/cost-comparison.json
 */
import fs from "node:fs";
import path from "node:path";
import { EVAL_ROOT, ensureDir, readJson, toPosix, writeJson } from "./lib.mjs";

const OUT_STEP_C = path.join(EVAL_ROOT, "out", "step-c");
const OUT_OPT = path.join(EVAL_ROOT, "out", "optimization");
const SAMPLES = [
  "S1-AXY48-background-visual",
  "S2-AXY33-stars-texture",
  "S3-AXY34-calendar-form",
];
const VARIANT_ORDER = [
  "C0-current",
  "C4-default",
  "C3-context-prefix",
  "C5-default-no-prefix",
];
const IMPROVEMENT_THRESHOLD = 0.1;

function readVariantResult(variant, sample) {
  const p = path.join(OUT_STEP_C, variant, sample, "variant-result.json");
  if (!fs.existsSync(p)) return null;
  try {
    return readJson(p);
  } catch {
    return null;
  }
}

function sampleMetrics(result) {
  if (!result) return { present: false, valid: false };
  const fixed = result.mutation && result.mutation.fixed_universe;
  const compare = result.mutation && result.mutation.compare;
  const killSetSize =
    fixed && typeof fixed.kill_set_size === "number" ? fixed.kill_set_size : null;
  const tokens =
    result.tokens && typeof result.tokens.total === "number"
      ? result.tokens.total
      : null;
  const costUsd =
    result.cli &&
    result.cli.result &&
    typeof result.cli.result.total_cost_usd === "number"
      ? result.cli.result.total_cost_usd
      : null;
  const valid = Boolean(
    result.status === "completed" &&
      result.oracle_check &&
      result.oracle_check.passed &&
      result.gate_verdict === "VALID" &&
      result.mutation &&
      result.mutation.status === "VALID" &&
      compare &&
      compare.kill_set_non_regression === true
  );
  return {
    present: true,
    valid,
    status: result.status || null,
    gate_verdict: result.gate_verdict || null,
    oracle_passed: Boolean(result.oracle_check && result.oracle_check.passed),
    mutation_status: result.mutation ? result.mutation.status : null,
    kill_set_non_regression: compare ? compare.kill_set_non_regression : null,
    kill_set_size: killSetSize,
    regressed_count: compare ? compare.regressed_count : null,
    gained_count: compare ? compare.gained_count : null,
    tokens_total: tokens,
    cost_usd: costUsd,
    rounds: typeof result.rounds === "number" ? result.rounds : null,
    new_tests: typeof result.new_tests === "number" ? result.new_tests : null,
    test_file_delta: result.test_file_delta || null,
    result_path: toPosix(
      path.relative(EVAL_ROOT, path.join(OUT_STEP_C, result.variant, result.sample_id, "variant-result.json"))
    ),
  };
}

function aggregateVariant(variant) {
  const samples = {};
  for (const sample of SAMPLES) {
    samples[sample] = sampleMetrics(readVariantResult(variant, sample));
  }
  const present = SAMPLES.filter((s) => samples[s].present);
  const validSamples = SAMPLES.filter((s) => samples[s].valid);
  const tokens = validSamples.reduce(
    (sum, s) => sum + (samples[s].tokens_total || 0),
    0
  );
  const kills = validSamples.reduce(
    (sum, s) => sum + (samples[s].kill_set_size || 0),
    0
  );
  const costUsd = validSamples.reduce(
    (sum, s) => sum + (samples[s].cost_usd || 0),
    0
  );
  const allSamplesValid = SAMPLES.every((s) => samples[s].valid);
  return {
    variant,
    samples,
    aggregate: {
      samples_present: present.length,
      samples_valid: validSamples.length,
      all_samples_valid: allSamplesValid,
      tokens_total: tokens || null,
      kill_set_size_total: kills || null,
      cost_per_kill: tokens > 0 && kills > 0 ? tokens / kills : null,
      cost_usd_total: costUsd || null,
      cost_usd_per_kill: costUsd > 0 && kills > 0 ? costUsd / kills : null,
      rounds_total: validSamples.reduce(
        (sum, s) => sum + (samples[s].rounds || 0),
        0
      ),
      new_tests_total: validSamples.reduce(
        (sum, s) => sum + (samples[s].new_tests || 0),
        0
      ),
    },
  };
}

function pctImprovement(base, candidate) {
  if (
    typeof base !== "number" ||
    typeof candidate !== "number" ||
    base <= 0 ||
    candidate <= 0
  ) {
    return null;
  }
  return ((base - candidate) / base) * 100;
}

function main() {
  const variants = {};
  for (const variant of VARIANT_ORDER) variants[variant] = aggregateVariant(variant);

  const c0 = variants["C0-current"];
  const acceptedRef = c0.aggregate.all_samples_valid ? c0 : null;
  let acceptedVariant = acceptedRef ? "C0-current" : null;
  let acceptedCostPerKill = acceptedRef
    ? acceptedRef.aggregate.cost_per_kill
    : null;

  const rounds = [];
  let nonImprovementStreak = 0;
  let regressionSeen = false;
  let promotedVariant = acceptedVariant;
  let stopReason = null;

  for (const variant of ["C4-default", "C3-context-prefix", "C5-default-no-prefix"]) {
    const entry = variants[variant];
    if (entry.aggregate.samples_present === 0) continue;
    const valid = entry.aggregate.all_samples_valid;
    const referenceVariant = acceptedVariant;
    const costPerKill = entry.aggregate.cost_per_kill;
    const improvementPct =
      acceptedCostPerKill != null && costPerKill != null
        ? pctImprovement(acceptedCostPerKill, costPerKill)
        : null;
    const significant = improvementPct != null && improvementPct >= IMPROVEMENT_THRESHOLD * 100;
    let outcome;
    if (!valid) {
      outcome = "REJECTED_GATE";
      if (
        SAMPLES.some(
          (s) =>
            entry.samples[s].present &&
            (entry.samples[s].oracle_passed === false ||
              entry.samples[s].kill_set_non_regression === false)
        )
      ) {
        regressionSeen = true;
      }
      nonImprovementStreak += 1;
    } else if (acceptedCostPerKill == null) {
      outcome = "ACCEPTED_NO_BASELINE_COST_REFERENCE";
      promotedVariant = variant;
      acceptedVariant = variant;
      acceptedCostPerKill = costPerKill;
      nonImprovementStreak = 0;
    } else if (significant) {
      outcome = "PROMOTED";
      promotedVariant = variant;
      acceptedVariant = variant;
      acceptedCostPerKill = costPerKill;
      nonImprovementStreak = 0;
    } else {
      outcome = "NO_SIGNIFICANT_IMPROVEMENT";
      nonImprovementStreak += 1;
    }
    rounds.push({
      variant,
      valid,
      all_samples_valid: valid,
      cost_per_kill: costPerKill,
      cost_usd_per_kill: entry.aggregate.cost_usd_per_kill,
      reference_variant: referenceVariant,
      improvement_pct_vs_reference: improvementPct,
      significant_improvement: significant,
      outcome,
      non_improvement_streak: nonImprovementStreak,
    });
  }

  if (nonImprovementStreak >= 3) {
    stopReason = "THREE_CONSECUTIVE_NON_IMPROVEMENT_ROUNDS_PAUSE_ROLLBACK";
  } else if (regressionSeen && promotedVariant === null) {
    stopReason = "REGRESSION_AND_NO_PASSING_CONFIGURATION";
  } else {
    stopReason = "CONVERGED_KNOB_SPACE_EXHAUSTED";
  }

  const c3 = variants["C3-context-prefix"];
  const contextAccepted = Boolean(
    c3.aggregate.all_samples_valid &&
      c3.aggregate.cost_per_kill != null &&
      acceptedCostPerKill != null &&
      c0.aggregate.cost_per_kill != null &&
      c3.aggregate.cost_per_kill <= c0.aggregate.cost_per_kill * (1 - IMPROVEMENT_THRESHOLD)
  );
  const contextDecision = contextAccepted
    ? "ACCEPT"
    : c3.aggregate.samples_present > 0
      ? "REJECTED_OR_UNVERIFIED_ROLLBACK"
      : "UNVERIFIED_NOT_RUN";

  const decision = {
    threshold_pct: IMPROVEMENT_THRESHOLD * 100,
    accepted_variant: acceptedVariant,
    promoted_variant: promotedVariant,
    context_stable_prefix: contextDecision,
    context_stable_prefix_recommended_value: contextAccepted,
    regression_seen: regressionSeen,
    stop_reason: stopReason,
    converged: true,
    default_config_recommendation: {
      context_stable_prefix: contextAccepted,
      note: contextAccepted
        ? "保留 stable_prefix；组合默认需按通过门禁的变体更新 validation"
        : "回滚 stable_prefix=false；若 C4-default 依赖 stable_prefix=true 运行，不以 C4 数据冒充回滚后的最终默认配置；若 C5-default-no-prefix 三样本通过门禁再以其数据收口",
    },
  };

  const report = {
    generated_at: new Date().toISOString(),
    threshold_pct: IMPROVEMENT_THRESHOLD * 100,
    samples: SAMPLES,
    variants,
    rounds,
    decision,
  };
  const costComparison = {
    generated_at: report.generated_at,
    threshold_pct: report.threshold_pct,
    metric: "fixed_universe cost_per_kill = Σtokens.total / Σkill_set_size over valid samples",
    variants: Object.fromEntries(
      Object.entries(variants).map(([k, v]) => [
        k,
        {
          aggregate: v.aggregate,
          samples: Object.fromEntries(
            Object.entries(v.samples).map(([s, m]) => [
              s,
              {
                present: m.present,
                valid: m.valid,
                gate_verdict: m.gate_verdict,
                kill_set_size: m.kill_set_size,
                tokens_total: m.tokens_total,
                cost_usd: m.cost_usd,
                cost_per_kill:
                  m.valid && m.tokens_total != null && m.kill_set_size
                    ? m.tokens_total / m.kill_set_size
                    : null,
                rounds: m.rounds,
                new_tests: m.new_tests,
              },
            ])
          ),
        },
      ])
    ),
    decision,
  };

  ensureDir(OUT_OPT);
  writeJson(path.join(OUT_OPT, "step-d-report.json"), report);
  writeJson(path.join(OUT_OPT, "cost-comparison.json"), costComparison);
  console.log(JSON.stringify({ report_path: "out/optimization/step-d-report.json", decision, rounds, aggregates: Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, v.aggregate])) }, null, 2));
}

main();