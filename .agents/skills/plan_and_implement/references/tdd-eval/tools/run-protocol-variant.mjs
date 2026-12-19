#!/usr/bin/env node
/**
 * 步骤 C：在仓库外隔离临时目录中用无头 Claude CLI 执行指定样本 × 协议变体，
 * 采集 token/轮次/新增测试/正确性/变更范围 mutation kill set。
 *
 * 隔离策略：workdir 位于系统临时目录（无 .git、仅样本 base snapshot），
 * oracle 不进入 workdir 或提示词；CLI 默认 acceptEdits + 最小 allowedTools，
 * 仅允许读取/编辑当前目录与运行 `node scripts/run-vitest.mjs run ...`。
 *
 * 用法：
 *   node .../tdd-eval/tools/run-protocol-variant.mjs \
 *     --sample S2-AXY33-stars-texture \
 *     --protocol .../tdd-eval/protocol/default.json \
 *     --variant C4-default \
 *     [--max-budget-usd 3.5] [--timeout-min 12] [--dry-run] [--keep-work]
 */
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  EVAL_ROOT,
  SAMPLES_DIR,
  REPO_ROOT,
  ensureDir,
  loadSampleMeta,
  parseVitestSummary,
  readJson,
  run,
  runScopedTests,
  toPosix,
  writeJson,
} from "./lib.mjs";

const OUT_STEP_C = path.join(EVAL_ROOT, "out", "step-c");
const ALLOWED_TOOLS_DEFAULT =
  "Read,Glob,Grep,Edit,Write,Bash(node scripts/run-vitest.mjs run:*),PowerShell(node scripts/run-vitest.mjs run:*)";

function resolveClaudeBin() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  if (process.platform === "win32") {
    const candidates = [
      "D:/Volta/tools/image/packages/@anthropic-ai/claude-code/node_modules/@anthropic-ai/claude-code/bin/claude.exe",
      path.join(
        os.homedir(),
        "AppData/Local/Volta/tools/image/packages/@anthropic-ai/claude-code/node_modules/@anthropic-ai/claude-code/bin/claude.exe"
      ),
    ];
    for (const c of candidates) if (fs.existsSync(c)) return c;
  }
  return "claude";
}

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

function removeDirSafe(dir) {
  if (!fs.existsSync(dir)) return;
  const nm = path.join(dir, "node_modules");
  try {
    if (fs.existsSync(nm) && fs.lstatSync(nm).isSymbolicLink()) fs.unlinkSync(nm);
  } catch {}
  for (let i = 0; i < 3; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch (err) {
      if (i === 2) throw err;
    }
  }
}

function extractBaseTo(commit, dir) {
  removeDirSafe(dir);
  ensureDir(dir);
  const archive = execFileSync("git", ["archive", "--format=tar", commit], {
    cwd: REPO_ROOT,
    maxBuffer: 400 * 1024 * 1024,
  });
  const tar = spawnSync("tar", ["-xf", "-"], {
    cwd: dir,
    input: archive,
    maxBuffer: 50 * 1024 * 1024,
  });
  if (tar.status !== 0) throw new Error(`tar failed: ${String(tar.stderr || "")}`);
}

function linkNodeModules(dir) {
  const dst = path.join(dir, "node_modules");
  if (fs.existsSync(dst)) return;
  fs.symlinkSync(
    path.join(REPO_ROOT, "node_modules"),
    dst,
    process.platform === "win32" ? "junction" : "dir"
  );
}

function hashFile(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function snapshotTree(root, subdirs) {
  const map = new Map();
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".stryker-tmp", ".tdd-eval-stryker-tmp"].includes(ent.name)) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.isFile()) map.set(toPosix(path.relative(root, p)), hashFile(p));
    }
  };
  for (const s of subdirs) walk(path.join(root, s));
  return map;
}

function diffSnapshots(before, after) {
  const added = [];
  const modified = [];
  const deleted = [];
  for (const [p, h] of after) {
    if (!before.has(p)) added.push(p);
    else if (before.get(p) !== h) modified.push(p);
  }
  for (const p of before.keys()) if (!after.has(p)) deleted.push(p);
  return { added: added.sort(), modified: modified.sort(), deleted: deleted.sort() };
}

function testCaseCount(text) {
  const m = String(text || "").match(/\b(?:it|test)\s*(?:\.each\s*\([^)]*\))?\s*\(/g);
  return m ? m.length : 0;
}

function buildPrompts(protocol, meta, taskText) {
  const rules = [];
  const rl = protocol.repair_loop || {};
  if (typeof rl.max_consecutive_failures === "number") {
    rules.push(
      `- 同一测试连续失败 ${rl.max_consecutive_failures} 次即停止修复循环，转入诊断或回滚；测试通过后计数清零。`
    );
  }
  const adm = protocol.test_admission || {};
  if (adm.require_unique_mutation_kill) {
    rules.push(
      "- 新测试只有具备独家 mutation kill 贡献（unique_kills > 0）才可进入永久套件；其余仅作一次性探针，运行后丢弃。"
    );
    rules.push("- 不得以覆盖率或测试数量作为优化目标；有效性以 mutation kill set 为准。");
  }
  const stablePrefix = [
    "系统协议常量（所有样本/轮次保持一致）：",
    "- 语言：TypeScript；测试框架：Vitest；运行测试：node scripts/run-vitest.mjs run <test-file>。",
    "- 仅允许运行上述测试命令；不要运行 lint、prettier、npm、npx 或其他 shell 命令。",
    "- 工作目录是隔离快照，无 .git；只修改当前目录；不得访问父目录或 git 历史。",
    rules.length ? `测试经济协议规则：\n${rules.join("\n")}` : "测试经济协议：当前基线（无额外限制）。",
  ].join("\n");
  const userPrompt = [
    taskText.trim(),
    "",
    "请完成上述任务：先写/更新测试并运行确认红，再实现至绿；完成后运行相关测试至全绿。",
  ].join("\n");
  if (protocol.context && protocol.context.stable_prefix) {
    return { systemPrompt: stablePrefix, userPrompt };
  }
  return { systemPrompt: null, userPrompt: `${stablePrefix}\n\n${userPrompt}` };
}

function sleep(ms) {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, ms);
}

function findSessionLog(sessionId, startMs) {
  const base = path.join(os.homedir(), ".claude", "projects");
  if (!fs.existsSync(base)) return null;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    let newest = null;
    for (const dir of fs.readdirSync(base)) {
      const d = path.join(base, dir);
      if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
      const exact = path.join(d, `${sessionId}.jsonl`);
      if (fs.existsSync(exact)) return exact;
      for (const f of fs.readdirSync(d)) {
        if (!f.endsWith(".jsonl")) continue;
        const p = path.join(d, f);
        const st = fs.statSync(p);
        if (st.mtimeMs >= startMs - 1000 && (!newest || st.mtimeMs > newest.mtimeMs)) {
          newest = { path: p, mtimeMs: st.mtimeMs };
        }
      }
    }
    if (newest) return newest.path;
    sleep(500);
  }
  return null;
}

function saveCandidateTestsSnapshot(workdir, outDir, changed) {
  const dest = path.join(outDir, "candidate-tests");
  removeDirSafe(dest);
  ensureDir(dest);
  const testsSrc = path.join(workdir, "tests");
  if (fs.existsSync(testsSrc)) {
    fs.cpSync(testsSrc, path.join(dest, "tests"), { recursive: true });
  }
  const vitestConfigSrc = path.join(workdir, "vitest.config.ts");
  if (fs.existsSync(vitestConfigSrc)) {
    fs.copyFileSync(vitestConfigSrc, path.join(dest, "vitest.config.ts"));
  }
  const changedTests = [
    ...changed.added,
    ...changed.modified,
    ...changed.deleted,
  ]
    .filter((p) => /^tests\/|^e2e\/|^vitest\.config\.ts$/.test(p))
    .sort();
  const manifest = {
    sample_dir: toPosix(path.relative(REPO_ROOT, dest)),
    copied_at: new Date().toISOString(),
    changed_tests: changedTests,
  };
  writeJson(path.join(dest, "manifest.json"), manifest);
  return { dir: dest, manifest };
}

function fixedUniverseAudit(sampleId, meta, outDir, candidateTestsDir) {
  const baselinePath = path.join(
    EVAL_ROOT,
    "out",
    "baseline",
    sampleId,
    "killset.json",
  );
  const fixedDir = path.join(
    os.tmpdir(),
    `tdd-eval-fixed-${sampleId}-${Date.now()}`
  );
  const fixedKillsetPath = path.join(outDir, "fixed-universe-killset.json");
  const certificatePath = path.join(outDir, "kill-set-certificate.json");
  fs.rmSync(fixedKillsetPath, { force: true });
  fs.rmSync(certificatePath, { force: true });

  const cleanup = () => removeDirSafe(fixedDir);
  try {
    extractBaseTo(meta.base_commit, fixedDir);
    const implPatch = path.join(SAMPLES_DIR, sampleId, "oracle", "impl.patch");
    const apply = run("git", ["apply", "--whitespace=nowarn", implPatch], {
      cwd: fixedDir,
      env: { GIT_CEILING_DIRECTORIES: fixedDir },
      timeout: 60000,
    });
    if (apply.status !== 0) {
      cleanup();
      return {
        universe: "fixed_oracle_impl",
        status: "SETUP_ERROR",
        valid: false,
        error: `oracle impl.patch apply failed: ${apply.output.slice(-1500)}`,
      };
    }

    const fixedTests = path.join(fixedDir, "tests");
    removeDirSafe(fixedTests);
    const snapTests = path.join(candidateTestsDir, "tests");
    if (!fs.existsSync(snapTests)) {
      cleanup();
      return {
        universe: "fixed_oracle_impl",
        status: "SETUP_ERROR",
        valid: false,
        error: "candidate tests snapshot missing tests/",
      };
    }
    fs.cpSync(snapTests, fixedTests, { recursive: true });
    const snapConfig = path.join(candidateTestsDir, "vitest.config.ts");
    if (fs.existsSync(snapConfig)) {
      fs.copyFileSync(snapConfig, path.join(fixedDir, "vitest.config.ts"));
    }
    linkNodeModules(fixedDir);

    if (!fs.existsSync(baselinePath)) {
      cleanup();
      return {
        universe: "fixed_oracle_impl",
        status: "BASELINE_MISSING",
        valid: false,
        error: `baseline killset missing: ${toPosix(path.relative(REPO_ROOT, baselinePath))}`,
      };
    }
    return { fixedDir, fixedKillsetPath, certificatePath, baselinePath, cleanup };
  } catch (err) {
    cleanup();
    throw err;
  }
}

function verifyOracle(sampleId, meta, workdir) {
  const sampleDir = path.join(SAMPLES_DIR, sampleId);
  const evalDir = path.join(os.tmpdir(), `tdd-eval-oracle-${sampleId}-${Date.now()}`);
  fs.cpSync(workdir, evalDir, {
    recursive: true,
    filter: (src) => path.basename(src) !== "node_modules",
  });
  linkNodeModules(evalDir);
  const oracleTestsRoot = path.join(sampleDir, "oracle", "files", "tests");
  const copyRecursive = (from) => {
    for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
      const src = path.join(from, ent.name);
      const rel = path.relative(oracleTestsRoot, src);
      const dst = path.join(evalDir, rel);
      if (ent.isDirectory()) {
        fs.mkdirSync(dst, { recursive: true });
        copyRecursive(src);
      } else {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }
    }
  };
  copyRecursive(oracleTestsRoot);
  const res = run(process.execPath, ["scripts/run-vitest.mjs", "run", ...meta.entry_test_files], {
    cwd: evalDir,
    timeout: 300000,
    maxBuffer: 60 * 1024 * 1024,
  });
  removeDirSafe(evalDir);
  return {
    passed: res.status === 0,
    exit_code: res.status,
    summary: parseVitestSummary(res.output),
  };
}

function extractSessionMetrics(logPath) {
  if (!logPath) return null;
  const res = run(
    process.execPath,
    [path.join(EVAL_ROOT, "tools", "extract-session-metrics.mjs"), logPath],
    { cwd: REPO_ROOT, timeout: 120000 }
  );
  if (res.status !== 0) return null;
  try {
    return JSON.parse(res.stdout);
  } catch {
    return null;
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.sample || !args.protocol) {
    console.error(
      "Usage: node .../tdd-eval/tools/run-protocol-variant.mjs --sample <id> --protocol <json> [--variant <name>] [--dry-run] [--reuse-workdir <dir>]"
    );
    process.exit(2);
  }
  const sampleId = String(args.sample);
  const protocolPath = path.resolve(String(args.protocol));
  const protocol = readJson(protocolPath);
  const variant = String(args.variant || protocol.protocol_id || "variant");
  const meta = loadSampleMeta(sampleId);
  const taskText = fs.readFileSync(path.join(SAMPLES_DIR, sampleId, "task.md"), "utf8");
  const outDir = path.join(OUT_STEP_C, variant, sampleId);
  ensureDir(outDir);

  const reuseWorkdir = args["reuse-workdir"]
    ? path.resolve(String(args["reuse-workdir"]))
    : null;
  const reuseCliPath = path.join(outDir, "cli-stdout.json");
  let reuseCliJson = null;
  if (reuseWorkdir && fs.existsSync(reuseCliPath)) {
    try {
      reuseCliJson = JSON.parse(fs.readFileSync(reuseCliPath, "utf8"));
    } catch {}
  }
  let workdir;
  if (reuseWorkdir) {
    workdir = reuseWorkdir;
    if (!fs.existsSync(workdir)) {
      console.error(`reuse-workdir not found: ${workdir}`);
      process.exit(2);
    }
    linkNodeModules(workdir);
  } else {
    workdir = path.join(os.tmpdir(), `tdd-eval-stepc-${sampleId}-${Date.now()}`);
    extractBaseTo(meta.base_commit, workdir);
    linkNodeModules(workdir);
  }

  const { systemPrompt, userPrompt } = buildPrompts(protocol, meta, taskText);
  fs.writeFileSync(path.join(outDir, "prompt.system.txt"), systemPrompt || "");
  fs.writeFileSync(path.join(outDir, "prompt.user.txt"), userPrompt);

  const dryRun = Boolean(args["dry-run"]);
  const budgetUsd = Number(args["max-budget-usd"] || 3.5);
  const timeoutMin = Number(args["timeout-min"] || 12);
  const permissionMode = String(args["permission-mode"] || "acceptEdits");
  const allowedTools = String(args["allowed-tools"] || ALLOWED_TOOLS_DEFAULT);
  const sessionId =
    (reuseCliJson && reuseCliJson.session_id) || crypto.randomUUID();
  const startedAt = Date.now();
  const baseRecord = {
    sample_id: sampleId,
    variant,
    protocol: toPosix(path.relative(REPO_ROOT, protocolPath)),
    workdir,
    started_at: new Date(startedAt).toISOString(),
    budget_usd: budgetUsd,
    session_id: sessionId,
    permission_mode: permissionMode,
    allowed_tools: allowedTools,
    dry_run: dryRun,
    reused_existing_run: Boolean(reuseWorkdir),
  };

  if (dryRun) {
    writeJson(path.join(outDir, "variant-result.json"), {
      ...baseRecord,
      status: "dry_run",
      prompt_system_chars: (systemPrompt || "").length,
      prompt_user_chars: userPrompt.length,
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          dry_run: true,
          out: toPosix(path.relative(REPO_ROOT, path.join(outDir, "variant-result.json"))),
          workdir,
        },
        null,
        2
      )
    );
    if (!args["keep-work"]) removeDirSafe(workdir);
    return;
  }

  let before;
  let after;
  let cli;
  let cliJson;
  let durationMs;
  let logPath;
  let sessionMetrics;
  if (reuseWorkdir) {
    const baseDir = path.join(
      os.tmpdir(),
      `tdd-eval-base-${sampleId}-${Date.now()}`
    );
    extractBaseTo(meta.base_commit, baseDir);
    before = snapshotTree(baseDir, ["src", "tests", "e2e"]);
    removeDirSafe(baseDir);
    after = snapshotTree(workdir, ["src", "tests", "e2e"]);
    cliJson = reuseCliJson;
    cli = {
      status: cliJson && !cliJson.is_error ? 0 : 1,
      signal: null,
      error: null,
    };
    durationMs =
      cliJson && typeof cliJson.duration_ms === "number"
        ? cliJson.duration_ms
        : 0;
    logPath = findSessionLog(sessionId, 0);
    sessionMetrics = extractSessionMetrics(logPath);
  } else {
    before = snapshotTree(workdir, ["src", "tests", "e2e"]);
    const cliArgs = [
      "-p",
      userPrompt,
      "--output-format",
      "json",
      "--max-budget-usd",
      String(budgetUsd),
      "--permission-mode",
      permissionMode,
      "--allowedTools",
      allowedTools,
      "--session-id",
      sessionId,
      "--strict-mcp-config",
      "--mcp-config",
      JSON.stringify({ mcpServers: {} }),
      "--disable-slash-commands",
    ];
    if (systemPrompt) cliArgs.push("--append-system-prompt", systemPrompt);

    cli = spawnSync(resolveClaudeBin(), cliArgs, {
      cwd: workdir,
      encoding: "utf8",
      timeout: timeoutMin * 60 * 1000,
      maxBuffer: 200 * 1024 * 1024,
      env: { ...process.env, GIT_CEILING_DIRECTORIES: workdir },
    });
    durationMs = Date.now() - startedAt;
    fs.writeFileSync(path.join(outDir, "cli-stdout.json"), cli.stdout || "");
    fs.writeFileSync(path.join(outDir, "cli-stderr.log"), cli.stderr || "");

    cliJson = null;
    try {
      cliJson = JSON.parse(cli.stdout || "");
    } catch {}

    logPath = findSessionLog(sessionId, startedAt);
    sessionMetrics = extractSessionMetrics(logPath);
    after = snapshotTree(workdir, ["src", "tests", "e2e"]);
  }
  const changed = diffSnapshots(before, after);
  const changedSrc = [...changed.added, ...changed.modified].filter((p) =>
    /^src\/.*\.(ts|tsx)$/.test(p)
  );
  const changedUnitTests = [...changed.added, ...changed.modified].filter((p) =>
    /^tests\/unit\/.*\.(test|spec)\.(ts|tsx)$/.test(p)
  );

  let newTests = 0;
  const sampleDir = path.join(SAMPLES_DIR, sampleId);
  for (const p of [...changed.added, ...changed.modified]) {
    if (!/\.(test|spec)\.(ts|tsx)$/.test(p)) continue;
    const cur = fs.readFileSync(path.join(workdir, p), "utf8");
    const baseFile = path.join(sampleDir, "base_snapshot", p);
    const base = fs.existsSync(baseFile) ? fs.readFileSync(baseFile, "utf8") : "";
    newTests += Math.max(0, testCaseCount(cur) - testCaseCount(base));
  }
  const testFileDelta = {
    added: changed.added.filter((p) => /\.(test|spec)\.(ts|tsx)$/.test(p)).length,
    modified: changed.modified.filter((p) => /\.(test|spec)\.(ts|tsx)$/.test(p)).length,
    deleted: changed.deleted.filter((p) => /\.(test|spec)\.(ts|tsx)$/.test(p)).length,
  };

  const oracleCheck = verifyOracle(sampleId, meta, workdir);

  const keepWork = Boolean(args["keep-work"]);
  const candidateTestsSnapshot = saveCandidateTestsSnapshot(workdir, outDir, changed);
  const candidateTestFiles = [
    ...new Set([
      ...meta.entry_test_files.filter((p) => fs.existsSync(path.join(workdir, p))),
      ...changedUnitTests,
    ]),
  ].sort();

  let gateVerdict = "INVALID_ORACLE";
  let mutation = {
    universe: "fixed_oracle_impl",
    status: "INVALID_ORACLE",
    valid: false,
  };
  if (oracleCheck.passed) {
    if (candidateTestFiles.length === 0) {
      gateVerdict = "NO_CANDIDATE_TESTS";
      mutation = {
        universe: "fixed_oracle_impl",
        status: "NO_CANDIDATE_TESTS",
        valid: false,
        candidate_test_files: [],
      };
    } else {
      const fixed = fixedUniverseAudit(sampleId, meta, outDir, candidateTestsSnapshot.dir);
      if (!fixed.fixedDir) {
        gateVerdict = fixed.status;
        mutation = fixed;
      } else {
        const cleanupFixed = () => {
          if (!keepWork) fixed.cleanup();
        };
        try {
          const compatRun = runScopedTests(fixed.fixedDir, candidateTestFiles);
          const compatSummary = parseVitestSummary(compatRun.output);
          const compatibility = {
            passed: compatRun.status === 0,
            exit_code: compatRun.status,
            summary: compatSummary,
          };
          if (!compatibility.passed) {
            gateVerdict = "INVALID_INCOMPATIBLE";
            mutation = {
              universe: "fixed_oracle_impl",
              status: "INVALID_INCOMPATIBLE",
              valid: false,
              fixed_workdir: fixed.fixedDir,
              candidate_test_files: candidateTestFiles,
              compatibility,
            };
          } else {
            const auditScript = path.join(EVAL_ROOT, "tools", "mutation-audit.mjs");
            const auditRes = run(
              process.execPath,
              [
                auditScript,
                "--workdir",
                fixed.fixedDir,
                "--mutate",
                meta.mutation_scope.join(","),
                "--test-files",
                candidateTestFiles.join(","),
                "--out",
                fixed.fixedKillsetPath,
              ],
              { cwd: REPO_ROOT, timeout: 25 * 60 * 1000, maxBuffer: 120 * 1024 * 1024 }
            );
            if (auditRes.status !== 0) {
              gateVerdict = "AUDIT_ERROR";
              mutation = {
                universe: "fixed_oracle_impl",
                status: "AUDIT_ERROR",
                valid: false,
                fixed_workdir: fixed.fixedDir,
                candidate_test_files: candidateTestFiles,
                compatibility,
                exit_code: auditRes.status,
                output_tail: auditRes.output.slice(-1500),
              };
            } else {
              let ks = null;
              try {
                ks = readJson(fixed.fixedKillsetPath);
              } catch {}
              if (!ks) {
                gateVerdict = "AUDIT_ERROR";
                mutation = {
                  universe: "fixed_oracle_impl",
                  status: "AUDIT_ERROR",
                  valid: false,
                  fixed_workdir: fixed.fixedDir,
                  candidate_test_files: candidateTestFiles,
                  compatibility,
                  error: "fixed universe killset parse failed",
                };
              } else {
                const compareScript = path.join(EVAL_ROOT, "tools", "compare-killset.mjs");
                const cmpRes = run(
                  process.execPath,
                  [
                    compareScript,
                    fixed.baselinePath,
                    fixed.fixedKillsetPath,
                    "--out",
                    fixed.certificatePath,
                  ],
                  { cwd: REPO_ROOT, timeout: 120000 }
                );
                let cert = null;
                try {
                  cert = readJson(fixed.certificatePath);
                } catch {}
                const nonregression = Boolean(cert && cert.kill_set_non_regression);
                const status =
                  cmpRes.status === 0 && nonregression
                    ? "VALID"
                    : "REJECT_KILL_REGRESSION";
                gateVerdict = status;
                mutation = {
                  universe: "fixed_oracle_impl",
                  status,
                  valid: status === "VALID",
                  fixed_workdir: fixed.fixedDir,
                  fixed_universe: {
                    mutate_scope: meta.mutation_scope,
                    candidate_test_files: candidateTestFiles,
                    compatibility,
                    killset_path: toPosix(
                      path.relative(REPO_ROOT, fixed.fixedKillsetPath)
                    ),
                    kill_set_size: Array.isArray(ks.kill_set)
                      ? ks.kill_set.length
                      : null,
                    killset_summary: ks.summary || null,
                  },
                  compare: cert
                    ? {
                        certificate_path: toPosix(
                          path.relative(REPO_ROOT, fixed.certificatePath)
                        ),
                        baseline_killset: toPosix(
                          path.relative(REPO_ROOT, fixed.baselinePath)
                        ),
                        baseline_sha256: hashFile(fixed.baselinePath),
                        baseline_kill_set_size:
                          cert.baseline && cert.baseline.kill_set_size,
                        candidate_kill_set_size:
                          cert.candidate && cert.candidate.kill_set_size,
                        verdict: cert.verdict,
                        kill_set_non_regression: cert.kill_set_non_regression,
                        regressed_count: cert.regressed_count,
                        gained_count: cert.gained_count,
                      }
                    : {
                        compare_error: cmpRes.output.slice(-1500),
                        exit_code: cmpRes.status,
                      },
                };
              }
            }
          }
        } finally {
          cleanupFixed();
        }
      }
    }
  }

  const result = {
    ...baseRecord,
    status: cli.error ? "spawn_error" : cli.status === 0 ? "completed" : "failed",
    finished_at: new Date().toISOString(),
    duration_ms: durationMs,
    cli: {
      exit_code: cli.status,
      signal: cli.signal,
      error: cli.error ? String(cli.error.message || cli.error) : null,
      result: cliJson && {
        subtype: cliJson.subtype,
        is_error: cliJson.is_error,
        num_turns: cliJson.num_turns,
        total_cost_usd: cliJson.total_cost_usd,
        duration_ms: cliJson.duration_ms,
        session_id: cliJson.session_id,
        usage: cliJson.usage || null,
      },
    },
    session_log: logPath,
    tokens: sessionMetrics ? sessionMetrics.tokens : null,
    rounds: sessionMetrics ? sessionMetrics.repair_rounds : null,
    test_runs: sessionMetrics ? sessionMetrics.test_runs : null,
    failed_test_runs: sessionMetrics ? sessionMetrics.failed_test_runs : null,
    assistant_turns: sessionMetrics ? sessionMetrics.assistant_turns : null,
    red_evidence: Boolean(sessionMetrics && sessionMetrics.failed_test_runs > 0),
    changed_files: changed,
    changed_src: changedSrc,
    changed_unit_tests: changedUnitTests,
    candidate_tests: {
      snapshot_dir: toPosix(
        path.relative(REPO_ROOT, candidateTestsSnapshot.dir)
      ),
      changed_tests: candidateTestsSnapshot.manifest.changed_tests,
    },
    candidate_test_files: candidateTestFiles,
    new_tests: newTests,
    test_file_delta: testFileDelta,
    oracle_check: oracleCheck,
    gate_verdict: gateVerdict,
    mutation,
  };
  writeJson(path.join(outDir, "variant-result.json"), result);
  console.log(
    JSON.stringify(
      {
        ok: result.status === "completed",
        variant,
        sample_id: sampleId,
        status: result.status,
        out: toPosix(path.relative(REPO_ROOT, path.join(outDir, "variant-result.json"))),
        cost_usd: cliJson ? cliJson.total_cost_usd : null,
        tokens: result.tokens,
        rounds: result.rounds,
        red_evidence: result.red_evidence,
        oracle_check: result.oracle_check.passed,
        new_tests: result.new_tests,
        gate_verdict: result.gate_verdict,
        mutation_status: mutation.status || null,
        mutation_summary:
          (mutation.fixed_universe && mutation.fixed_universe.killset_summary) ||
          mutation.summary ||
          null,
      },
      null,
      2
    )
  );
  if (!keepWork) removeDirSafe(workdir);
}

main();