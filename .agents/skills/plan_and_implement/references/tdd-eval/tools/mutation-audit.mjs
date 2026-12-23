#!/usr/bin/env node
/**
 * 对指定样本/变更范围运行 Stryker 变异审计，输出 per-test kill set JSON。
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --sample <id> [--workdir <dir>] [--out <json>]
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --workdir <dir> --mutate <f1,f2> --test-files <t1,t2> --out <json>
 *
 * 输出包含：
 *   kill_set                全局被杀死变异体集合（file#id）
 *   per_test[].kills        该测试杀死的变异体
 *   per_test[].unique_kills 该测试独家杀死的变异体（killedBy 仅该测试）
 *   summary                 变异状态计数与 kill set 规模
 */
import fs from "node:fs";
import path from "node:path";
import {
  EVAL_ROOT,
  REPO_ROOT,
  WORK_DIR,
  ensureDir,
  loadSampleMeta,
  readJson,
  run,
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

function splitList(v) {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  return String(v)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const VITEST_CONFIG_CANDIDATES = [
  "vitest.config.ts",
  "vitest.config.mts",
  "vitest.config.cts",
  "vitest.config.js",
  "vitest.config.mjs",
  "vitest.config.cjs",
];

function resolveVitestConfig(workdir, override) {
  if (override !== undefined && override !== true) return String(override);
  for (const name of VITEST_CONFIG_CANDIDATES) {
    if (fs.existsSync(path.join(workdir, name))) return name;
  }
  return "vitest.config.ts";
}

function resolveIgnoreStatic(workdir, override) {
  if (override !== undefined) {
    if (typeof override === "boolean") return override;
    const normalized = String(override).toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  const projectConfigPath = path.join(workdir, "stryker.config.json");
  if (fs.existsSync(projectConfigPath)) {
    try {
      const projectConfig = readJson(projectConfigPath);
      if (typeof projectConfig?.ignoreStatic === "boolean") {
        return projectConfig.ignoreStatic;
      }
    } catch {
      // 根配置不可读时回退 Stryker 默认值
    }
  }
  return false;
}

function buildKillSet(report, sampleId, mutateScope, testFiles) {
  const tests = new Map();
  for (const [tf, obj] of Object.entries(report.testFiles || {})) {
    for (const t of obj.tests || []) {
      const id = String(t.id);
      tests.set(id, {
        test_id: id,
        test_name: t.name || "",
        test_file: toPosix(tf),
        kills: [],
        unique_kills: [],
      });
    }
  }

  const statusCounts = {};
  const killSet = new Set();
  const mutantToKillers = new Map();
  let totalMutants = 0;

  for (const [file, data] of Object.entries(report.files || {})) {
    const p = toPosix(file);
    for (const m of data.mutants || []) {
      totalMutants += 1;
      statusCounts[m.status] = (statusCounts[m.status] || 0) + 1;
      const mutantKey = `${p}#${m.id}`;
      if (m.status === "Killed") {
        const killers = (m.killedBy || []).map(String);
        if (killers.length > 0) {
          killSet.add(mutantKey);
          mutantToKillers.set(mutantKey, killers);
          for (const tid of killers) {
            if (!tests.has(tid)) {
              tests.set(tid, {
                test_id: tid,
                test_name: "(unknown test id)",
                test_file: "",
                kills: [],
                unique_kills: [],
              });
            }
            tests.get(tid).kills.push(mutantKey);
          }
          if (new Set(killers).size === 1) {
            const tid = killers[0];
            if (!tests.has(tid)) {
              tests.set(tid, {
                test_id: tid,
                test_name: "(unknown test id)",
                test_file: "",
                kills: [],
                unique_kills: [],
              });
            }
            tests.get(tid).unique_kills.push(mutantKey);
          }
        }
      }
    }
  }

  const perTest = [...tests.values()]
    .map((t) => ({
      ...t,
      kills: [...new Set(t.kills)].sort(),
      unique_kills: [...new Set(t.unique_kills)].sort(),
      kills_count: new Set(t.kills).size,
      unique_kills_count: new Set(t.unique_kills).size,
    }))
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

  const ignored = statusCounts.Ignored || 0;
  const killed = statusCounts.Killed || 0;
  const effectiveMutants = totalMutants - ignored;
  const summary = {
    total_mutants: totalMutants,
    effective_mutants: effectiveMutants,
    mutation_score:
      effectiveMutants > 0
        ? Number(((killed / effectiveMutants) * 100).toFixed(2))
        : 0,
    killed,
    survived: statusCounts.Survived || 0,
    no_coverage: statusCounts.NoCoverage || 0,
    timeout: statusCounts.Timeout || 0,
    runtime_error: statusCounts.RuntimeError || 0,
    compile_error: statusCounts.CompileError || 0,
    ignored,
    pending: statusCounts.Pending || 0,
    kill_set_size: killSet.size,
    unique_kill_mutants: uniqueKillMutants.size,
    tests_total: perTest.length,
    tests_with_unique_kills: perTest.filter((t) => t.unique_kills_count > 0)
      .length,
    tests_zero_unique_kills: perTest.filter((t) => t.unique_kills_count === 0)
      .length,
  };

  return {
    sample_id: sampleId || null,
    generated_at: new Date().toISOString(),
    mutate_scope: mutateScope,
    test_files: testFiles,
    summary,
    kill_set: [...killSet].sort(),
    per_test: perTest,
    status_counts: statusCounts,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const sampleId = args.sample ? String(args.sample) : null;
  let workdir;
  let mutateScope;
  let testFiles;
  if (sampleId) {
    const meta = loadSampleMeta(sampleId);
    workdir = path.resolve(args.workdir || path.join(WORK_DIR, sampleId));
    mutateScope = splitList(args.mutate || meta.mutation_scope);
    testFiles = splitList(args["test-files"] || meta.entry_test_files);
  } else {
    if (!args.workdir) {
      console.error("--workdir is required when --sample is not provided");
      process.exit(2);
    }
    workdir = path.resolve(String(args.workdir));
    mutateScope = splitList(args.mutate);
    testFiles = splitList(args["test-files"]);
  }
  if (mutateScope.length === 0) {
    console.error("mutate scope is empty");
    process.exit(2);
  }
  if (!fs.existsSync(workdir)) {
    console.error(`workdir not found: ${workdir}`);
    process.exit(2);
  }
  const missingMutate = mutateScope.filter(
    (p) => !fs.existsSync(path.join(workdir, p)),
  );
  if (missingMutate.length > 0) {
    console.error(
      `mutate files missing in workdir: ${missingMutate.join(", ")}`,
    );
    process.exit(2);
  }

  const configName = ".tdd-eval-stryker.json";
  const reportName = ".tdd-eval-mutation.json";
  const configPath = path.join(workdir, configName);
  const reportPath = path.join(workdir, reportName);
  fs.rmSync(reportPath, { force: true });
  fs.rmSync(path.join(workdir, ".tdd-eval-stryker-tmp"), {
    recursive: true,
    force: true,
  });
  const config = {
    testRunner: "vitest",
    coverageAnalysis: "perTest",
    // 关闭首杀即停：killedBy 记录全部能杀死该变异体的测试，unique_kills 才是真独家贡献
    disableBail: true,
    // 与项目根 stryker.config.json 对齐；静态变异体在 Vitest runner 下不可激活
    ignoreStatic: resolveIgnoreStatic(workdir, args["ignore-static"]),
    // S3 等大测试套件单次运行接近 Stryker 默认超时边界，固定 30s 余量避免
    // Killed/Timeout 分类随机器负载抖动（不改变 kill-set 定义）。
    timeoutMS: Number(args["timeout-ms"] || 30000),
    plugins: ["@stryker-mutator/vitest-runner"],
    // Windows 下 workdir 的 node_modules 是 junction，Stryker 的 findNodeModulesList
    // 只识别真实目录；在临时快照 workdir 上启用 inPlace 绕过 sandbox 复制问题。
    inPlace: true,
    mutate: mutateScope,
    testFiles,
    vitest: {
      configFile: resolveVitestConfig(workdir, args["vitest-config"]),
      related: false,
    },
    ignorePatterns: [
      ".agents",
      ".claude",
      ".codegraph",
      ".codex",
      ".dsh",
      ".env",
      ".git",
      ".github",
      ".githooks",
      ".next",
      ".playwright-mcp",
      ".stryker-tmp",
      ".tdd-eval-stryker-tmp",
      ".vscode",
      "agent-service",
      "blob-report",
      "coverage",
      "docs",
      "e2e",
      "playwright-report",
      "reports",
      "studybuddyui",
      "test-results",
      "website",
    ],
    reporters: ["json"],
    jsonReporter: { fileName: reportName },
    thresholds: { high: 100, low: 0, break: 0 },
    tempDirName: ".tdd-eval-stryker-tmp",
    cleanTempDir: "always",
    disableTypeChecks: true,
    concurrency: Number(args.concurrency || 4),
    logLevel: "warn",
  };
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");

  const strykerBin = path.join(
    REPO_ROOT,
    "node_modules",
    "@stryker-mutator",
    "core",
    "bin",
    "stryker.js",
  );
  const started = Date.now();
  const res = run(process.execPath, [strykerBin, "run", configName], {
    cwd: workdir,
    timeout: 20 * 60 * 1000,
    maxBuffer: 100 * 1024 * 1024,
  });
  const durationMs = Date.now() - started;

  if (!fs.existsSync(reportPath)) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          stage: "stryker",
          status: res.status,
          duration_ms: durationMs,
          error: res.error,
          output_tail: res.output.slice(-4000),
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const report = readJson(reportPath);
  const result = buildKillSet(report, sampleId, mutateScope, testFiles);
  result.duration_ms = durationMs;
  result.stryker_exit_code = res.status;

  const outPath = path.resolve(
    args.out ||
      (sampleId
        ? path.join(EVAL_ROOT, "out", "mutation", sampleId, "killset.json")
        : path.join(EVAL_ROOT, "out", "mutation", "killset.json")),
  );
  ensureDir(path.dirname(outPath));
  writeJson(outPath, result);
  console.log(
    JSON.stringify(
      {
        ok: true,
        sample_id: result.sample_id,
        out: toPosix(path.relative(REPO_ROOT, outPath)),
        duration_ms: durationMs,
        summary: result.summary,
      },
      null,
      2,
    ),
  );
}

main();
