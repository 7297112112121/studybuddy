#!/usr/bin/env node
/**
 * 运行单个样本的基线流程：
 *   1) 从 base_commit 物化父提交快照到 out/work/<id>（无 .git）
 *   2) 应用 oracle/tests.patch（正确测试）→ 运行入口测试，确认红
 *   3) 应用 oracle/impl.patch（正确实现）→ 运行入口测试，确认绿
 *   4) 从本地 AI session 日志提取 token / 轮次（若日志存在）
 *   5) 对变更 src 范围运行 mutation 审计，输出 per-test kill set（含 unique_kills）
 *   6) 写 out/baseline/<id>/{metrics.json,killset.json}
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-sample.mjs --sample <id> [--skip-mutation] [--keep-work]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  BASELINE_DIR,
  EVAL_ROOT,
  REPO_ROOT,
  SAMPLES_DIR,
  WORK_DIR,
  applyPatch,
  ensureDir,
  linkNodeModules,
  loadOracleProvenance,
  loadSampleMeta,
  materializeBase,
  parseVitestSummary,
  readJson,
  relFromRepo,
  removeDir,
  run,
  runScopedTests,
  toPosix,
  writeJson,
} from "./lib.mjs";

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

function analyzeTestDelta(sampleDir, provenance) {
  const patchFile = path.join(sampleDir, "oracle", "tests.patch");
  const patch = fs.existsSync(patchFile)
    ? fs.readFileSync(patchFile, "utf8")
    : "";
  const addedLines = patch
    .split(/\r?\n/)
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"));
  const caseRe = /\b(?:it|test)\s*(?:\.each\s*\([^)]*\))?\s*\(/;
  const addedCases = addedLines.filter((l) => caseRe.test(l)).length;
  const removedCases = patch
    .split(/\r?\n/)
    .filter((l) => l.startsWith("-") && !l.startsWith("---"))
    .filter((l) => caseRe.test(l)).length;

  const testPaths = provenance.classified.test_paths || [];
  const isTestFile = (p) => /\.(test|spec)\.(ts|tsx)$/.test(p);
  const counts = { added: 0, modified: 0, deleted: 0 };
  for (const e of testPaths) {
    if (!isTestFile(e.new_path)) continue;
    if (e.status === "A") counts.added += 1;
    else if (e.status === "D") counts.deleted += 1;
    else counts.modified += 1;
  }
  const changedTestFiles = testPaths.filter((e) =>
    isTestFile(e.new_path),
  ).length;
  return {
    new_tests: addedCases,
    removed_test_cases: removedCases,
    test_file_delta: {
      ...counts,
      total_changed: changedTestFiles,
    },
    test_paths: testPaths.map((e) => ({
      status: e.status,
      path: e.new_path,
    })),
  };
}

function loadSessionMetrics(provenance) {
  const rel = provenance.session_log_rel_home;
  if (!rel) return { available: false, reason: "no session_log_rel_home" };
  const abs = path.join(os.homedir(), rel);
  if (!fs.existsSync(abs)) {
    return {
      available: false,
      reason: "session log not found",
      session_log_path: abs,
    };
  }
  const extractor = path.join(
    EVAL_ROOT,
    "tools",
    "extract-session-metrics.mjs",
  );
  const res = run(process.execPath, [extractor, abs], {
    cwd: REPO_ROOT,
    timeout: 120000,
  });
  if (res.status !== 0) {
    return {
      available: false,
      reason: `extractor failed: ${res.output.slice(-500)}`,
      session_log_path: abs,
    };
  }
  const metrics = JSON.parse(res.stdout);
  return {
    available: true,
    session_log_path: abs,
    metrics,
  };
}

function runMutationAudit(sampleId, workdir, outFile) {
  const auditScript = path.join(EVAL_ROOT, "tools", "mutation-audit.mjs");
  const res = run(
    process.execPath,
    [auditScript, "--sample", sampleId, "--workdir", workdir, "--out", outFile],
    { cwd: REPO_ROOT, timeout: 20 * 60 * 1000, maxBuffer: 120 * 1024 * 1024 },
  );
  if (res.status !== 0) {
    return {
      ok: false,
      exit_code: res.status,
      error: res.error,
      output_tail: res.output.slice(-3000),
    };
  }
  let parsed = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = null;
  }
  return { ok: true, result: parsed, out: outFile };
}

export function runSample(sampleId, opts = {}) {
  const sampleDir = path.join(SAMPLES_DIR, sampleId);
  const meta = loadSampleMeta(sampleId);
  const provenance = loadOracleProvenance(sampleId);
  const outDir = path.join(BASELINE_DIR, sampleId);
  ensureDir(outDir);
  const workdir = path.join(WORK_DIR, sampleId);

  const record = {
    sample_id: sampleId,
    kind: meta.kind,
    title: meta.title,
    base_commit: meta.base_commit,
    source_commit: provenance.source_commit,
    started_at: new Date().toISOString(),
    paths: {
      sample_dir: relFromRepo(sampleDir),
      workdir: relFromRepo(workdir),
      metrics_out: relFromRepo(path.join(outDir, "metrics.json")),
      killset_out: relFromRepo(path.join(outDir, "killset.json")),
    },
  };

  // 1) 物化父提交快照
  materializeBase(meta.base_commit, workdir);
  linkNodeModules(workdir);

  // 2) 应用正确测试（oracle/tests.patch）并验证红
  const testsPatch = path.join(sampleDir, "oracle", "tests.patch");
  const testsApply = applyPatch(workdir, testsPatch);
  if (testsApply.status !== 0) {
    throw new Error(
      `[${sampleId}] tests.patch apply failed: ${testsApply.output.slice(-1000)}`,
    );
  }
  const redRun = runScopedTests(workdir, meta.entry_test_files);
  const redSummary = parseVitestSummary(redRun.output);
  record.verification = {
    red: {
      ok: redRun.status !== 0,
      exit_code: redRun.status,
      summary: redSummary,
      note: "正确测试在父提交上运行，期望非零退出（红）",
    },
  };
  if (redRun.status === 0) {
    record.verification.red.error =
      "red check failed: tests passed on base commit";
  }

  // 3) 应用正确实现（oracle/impl.patch）并验证绿
  const implPatch = path.join(sampleDir, "oracle", "impl.patch");
  const implApply = applyPatch(workdir, implPatch);
  if (implApply.status !== 0) {
    throw new Error(
      `[${sampleId}] impl.patch apply failed: ${implApply.output.slice(-1000)}`,
    );
  }
  const greenRun = runScopedTests(workdir, meta.entry_test_files);
  const greenSummary = parseVitestSummary(greenRun.output);
  record.verification.green = {
    ok: greenRun.status === 0,
    exit_code: greenRun.status,
    summary: greenSummary,
    note: "应用正确实现后运行入口测试，期望零退出（绿）",
  };
  record.verification.reference_replay_rounds = greenRun.status === 0 ? 1 : 0;

  // 4) 成本/测试增量
  record.test_delta = analyzeTestDelta(sampleDir, provenance);
  record.new_tests = record.test_delta.new_tests;
  record.test_file_delta = record.test_delta.test_file_delta;

  const session = loadSessionMetrics(provenance);
  record.session_metrics = session;
  if (session.available) {
    record.tokens = session.metrics.tokens;
    record.rounds = session.metrics.repair_rounds;
    record.repair_rounds = session.metrics.repair_rounds;
    record.assistant_turns = session.metrics.assistant_turns;
    record.tool_calls = session.metrics.tool_calls;
    record.test_runs = session.metrics.test_runs;
    record.failed_test_runs = session.metrics.failed_test_runs;
    record.cost_source = "local-ai-session-log";
  } else {
    record.tokens = null;
    record.rounds = null;
    record.repair_rounds = null;
    record.cost_source = "unavailable";
  }

  // 5) mutation 审计（变更范围）
  let killset = null;
  if (!opts.skipMutation) {
    const killsetPath = path.join(outDir, "killset.json");
    const audit = runMutationAudit(sampleId, workdir, killsetPath);
    if (!audit.ok) {
      record.mutation = audit;
    } else {
      killset = readJson(killsetPath);
      // 供 compare-killset.mjs 同时比较 kill set 与成本（metrics.json 直接作为比较输入）
      record.kill_set = killset.kill_set;
      record.killset_summary = killset.summary;
      record.mutation = {
        ok: true,
        killset_path: relFromRepo(killsetPath),
        summary: killset.summary,
        unique_kills_total: killset.per_test.reduce(
          (acc, t) => acc + t.unique_kills_count,
          0,
        ),
        per_test_count: killset.per_test.length,
        duration_ms: killset.duration_ms,
      };
    }
  } else {
    record.mutation = { ok: false, skipped: true };
  }

  // 6) 落盘 metrics.json
  record.finished_at = new Date().toISOString();
  const metricsPath = path.join(outDir, "metrics.json");
  writeJson(metricsPath, record);

  if (!opts.keepWork) {
    try {
      removeDir(workdir);
    } catch {
      // 忽略 Windows 目录占用清理失败
    }
  }

  return record;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const sampleId = args.sample;
  if (!sampleId) {
    console.error(
      "Usage: node .agents/skills/plan_and_implement/references/tdd-eval/tools/run-sample.mjs --sample <id> [--skip-mutation] [--keep-work]",
    );
    process.exit(2);
  }
  try {
    const record = runSample(String(sampleId), {
      skipMutation: Boolean(args["skip-mutation"]),
      keepWork: Boolean(args["keep-work"]),
    });
    console.log(
      JSON.stringify(
        {
          ok: Boolean(record.verification.green.ok),
          sample_id: record.sample_id,
          tokens: record.tokens,
          rounds: record.rounds,
          new_tests: record.new_tests,
          test_file_delta: record.test_file_delta,
          verification: {
            red_ok: record.verification.red.ok,
            green_ok: record.verification.green.ok,
          },
          mutation: record.mutation,
          metrics_out: record.paths.metrics_out,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    console.error(String(err && err.stack ? err.stack : err));
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
