#!/usr/bin/env node
/**
 * 从 Stryker JSON 报告生成 per-test kill set（含 unique_kills），
 * 可选与 baseline kill set 比较；kill set 回退即退出码 1（REJECT）。
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/scripts/tdd-econ-killset.mjs [--report reports/mutation/mutation.json]
 *     [--out reports/mutation/killset.json] [--baseline <killset.json>]
 */
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      args[argv[i].slice(2)] =
        argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
  }
  return args;
}

function normalizeFile(p) {
  return String(p || "")
    .split("\\")
    .join("/");
}

function buildKillSet(report) {
  const tests = new Map();
  for (const [tf, obj] of Object.entries(report.testFiles || {})) {
    for (const t of obj.tests || []) {
      const id = String(t.id);
      tests.set(id, {
        test_id: id,
        test_name: t.name || "",
        test_file: normalizeFile(tf),
        kills: [],
        unique_kills: [],
      });
    }
  }
  const statusCounts = {};
  const killSet = new Set();
  let totalMutants = 0;

  const ensureTest = (id) => {
    if (!tests.has(id)) {
      tests.set(id, {
        test_id: id,
        test_name: "(unknown test id)",
        test_file: "",
        kills: [],
        unique_kills: [],
      });
    }
    return tests.get(id);
  };

  for (const [file, data] of Object.entries(report.files || {})) {
    const p = normalizeFile(file);
    for (const m of data.mutants || []) {
      totalMutants += 1;
      statusCounts[m.status] = (statusCounts[m.status] || 0) + 1;
      if (m.status !== "Killed") continue;
      const killers = (m.killedBy || []).map(String);
      if (killers.length === 0) continue;
      const key = `${p}#${m.id}`;
      killSet.add(key);
      for (const tid of killers) ensureTest(tid).kills.push(key);
      const uniqueKillers = [...new Set(killers)];
      if (uniqueKillers.length === 1) {
        ensureTest(uniqueKillers[0]).unique_kills.push(key);
      }
    }
  }

  const perTest = [...tests.values()]
    .map((t) => {
      const kills = [...new Set(t.kills)].sort();
      const uniqueKills = [...new Set(t.unique_kills)].sort();
      return {
        ...t,
        kills,
        unique_kills: uniqueKills,
        kills_count: kills.length,
        unique_kills_count: uniqueKills.length,
      };
    })
    .sort((a, b) => {
      if (b.unique_kills_count !== a.unique_kills_count) {
        return b.unique_kills_count - a.unique_kills_count;
      }
      return (
        b.kills_count - a.kills_count || a.test_id.localeCompare(b.test_id)
      );
    });

  const uniqueKillMutants = new Set();
  for (const t of perTest)
    for (const m of t.unique_kills) uniqueKillMutants.add(m);
  return {
    generated_at: new Date().toISOString(),
    summary: {
      total_mutants: totalMutants,
      killed: statusCounts.Killed || 0,
      survived: statusCounts.Survived || 0,
      no_coverage: statusCounts.NoCoverage || 0,
      timeout: statusCounts.Timeout || 0,
      runtime_error: statusCounts.RuntimeError || 0,
      compile_error: statusCounts.CompileError || 0,
      ignored: statusCounts.Ignored || 0,
      kill_set_size: killSet.size,
      unique_kill_mutants: uniqueKillMutants.size,
      tests_total: perTest.length,
      tests_with_unique_kills: perTest.filter((t) => t.unique_kills_count > 0)
        .length,
      tests_zero_unique_kills: perTest.filter((t) => t.unique_kills_count === 0)
        .length,
    },
    kill_set: [...killSet].sort(),
    per_test: perTest,
  };
}

function readKillSet(file) {
  const obj = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Array.isArray(obj.kill_set)) return obj.kill_set.map(String);
  if (obj.killset && Array.isArray(obj.killset.kill_set))
    return obj.killset.kill_set.map(String);
  throw new Error(`No kill_set array found in ${file}`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const reportPath = path.resolve(
    args.report || "reports/mutation/mutation.json",
  );
  const outPath = path.resolve(args.out || "reports/mutation/killset.json");
  if (!fs.existsSync(reportPath)) {
    console.error(`Stryker report not found: ${reportPath}`);
    process.exit(2);
  }
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const killset = buildKillSet(report);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(killset, null, 2) + "\n");

  let comparison = null;
  let rejected = false;
  if (args.baseline) {
    const baselinePath = path.resolve(String(args.baseline));
    const baseline = new Set(readKillSet(baselinePath));
    const candidate = new Set(killset.kill_set);
    const regressed = [...baseline].filter((m) => !candidate.has(m)).sort();
    rejected = regressed.length > 0;
    comparison = {
      baseline: baselinePath,
      baseline_kill_set_size: baseline.size,
      candidate_kill_set_size: candidate.size,
      regression: rejected,
      regressed_count: regressed.length,
      regressed_mutants: regressed,
      verdict: rejected ? "REJECT" : "ACCEPT",
      rule: "kill set 回退即拒绝",
    };
    killset.comparison = comparison;
    fs.writeFileSync(outPath, JSON.stringify(killset, null, 2) + "\n");
  }

  console.log(
    JSON.stringify({
      ok: !rejected,
      out: outPath,
      kill_set_size: killset.summary.kill_set_size,
      unique_kill_mutants: killset.summary.unique_kill_mutants,
      tests_total: killset.summary.tests_total,
      tests_with_unique_kills: killset.summary.tests_with_unique_kills,
      comparison,
    }),
  );
  process.exit(rejected ? 1 : 0);
}

main();
