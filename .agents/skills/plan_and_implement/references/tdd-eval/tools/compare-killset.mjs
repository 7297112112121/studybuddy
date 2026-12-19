#!/usr/bin/env node
/**
 * 比较 baseline 与后续轮次的 kill set 与成本。
 * 硬规则：kill set 回退即拒绝（candidate.kill_set 必须覆盖 baseline.kill_set）。
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline.json> <candidate.json> [--out <json>]
 *
 * 输入可接受 mutation-audit 的 killset JSON（含 kill_set），
 * 或包含 killset.kill_set / baseline 包装的对象。
 * 存在 kill set 回退时退出码为 1，否则为 0。
 */
import fs from "node:fs";
import path from "node:path";
import { writeJson } from "./lib.mjs";

function parseArgs(argv) {
  const positional = [];
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = argv[++i];
    else positional.push(argv[i]);
  }
  return { positional, out };
}

function readInput(file) {
  const obj = JSON.parse(fs.readFileSync(file, "utf8"));
  let killSet = null;
  if (Array.isArray(obj.kill_set)) killSet = obj.kill_set;
  else if (obj.killset && Array.isArray(obj.killset.kill_set))
    killSet = obj.killset.kill_set;
  else if (Array.isArray(obj.killed_mutants)) killSet = obj.killed_mutants;
  if (!killSet) {
    throw new Error(`No kill_set array found in ${file}`);
  }
  const cost = obj.cost || obj.metrics || null;
  const tokens = obj.tokens || (cost && cost.tokens) || null;
  const rounds =
    obj.repair_rounds ??
    obj.rounds ??
    (cost && (cost.repair_rounds ?? cost.rounds)) ??
    null;
  const newTests = obj.new_tests ?? (cost && cost.new_tests) ?? null;
  return {
    file,
    kill_set: [...new Set(killSet.map(String))].sort(),
    tokens,
    rounds,
    new_tests: newTests,
    summary: obj.summary || (obj.killset && obj.killset.summary) || null,
  };
}

function costDelta(a, b) {
  const pick = (v, keys) => {
    if (v == null) return null;
    if (typeof v === "number") return v;
    for (const k of keys) if (typeof v[k] === "number") return v[k];
    return null;
  };
  const tokenKeys = [
    "total",
    "input",
    "output",
    "cache_read",
    "cache_creation",
  ];
  const tokenDelta = {};
  for (const k of tokenKeys) {
    const av = pick(a.tokens, [k]);
    const bv = pick(b.tokens, [k]);
    if (av != null || bv != null) tokenDelta[k] = (bv || 0) - (av || 0);
  }
  return {
    tokens_delta: Object.keys(tokenDelta).length ? tokenDelta : null,
    rounds_delta:
      a.rounds != null || b.rounds != null
        ? (b.rounds || 0) - (a.rounds || 0)
        : null,
    new_tests_delta:
      a.new_tests != null || b.new_tests != null
        ? (b.new_tests || 0) - (a.new_tests || 0)
        : null,
  };
}

function main() {
  const { positional, out } = parseArgs(process.argv.slice(2));
  if (positional.length < 2) {
    console.error(
      "Usage: node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline.json> <candidate.json> [--out <json>]",
    );
    process.exit(2);
  }
  const baseline = readInput(path.resolve(positional[0]));
  const candidate = readInput(path.resolve(positional[1]));
  const baseSet = new Set(baseline.kill_set);
  const candSet = new Set(candidate.kill_set);
  const regressed = [...baseSet].filter((m) => !candSet.has(m)).sort();
  const gained = [...candSet].filter((m) => !baseSet.has(m)).sort();
  const regression = regressed.length > 0;
  const result = {
    generated_at: new Date().toISOString(),
    rule: "kill set 回退即拒绝：candidate.kill_set 必须包含 baseline.kill_set 的全部变异体",
    baseline: {
      file: path.resolve(positional[0]),
      kill_set_size: baseline.kill_set.length,
      tokens: baseline.tokens,
      rounds: baseline.rounds,
      new_tests: baseline.new_tests,
    },
    candidate: {
      file: path.resolve(positional[1]),
      kill_set_size: candidate.kill_set.length,
      tokens: candidate.tokens,
      rounds: candidate.rounds,
      new_tests: candidate.new_tests,
    },
    kill_set_non_regression: !regression,
    regression,
    verdict: regression ? "REJECT" : "ACCEPT",
    regressed_mutants: regressed,
    regressed_count: regressed.length,
    gained_mutants: gained,
    gained_count: gained.length,
    cost_delta: costDelta(baseline, candidate),
  };
  const json = JSON.stringify(result, null, 2) + "\n";
  if (out) writeJson(path.resolve(out), result);
  else process.stdout.write(json);
  process.exit(regression ? 1 : 0);
}

main();
