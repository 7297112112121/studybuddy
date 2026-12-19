#!/usr/bin/env node
/**
 * 离线自检固定 mutant universe 口径（不调用模型 API）：
 * 用 oracle 测试作为“候选测试”覆盖 oracle 实现，运行 mutation audit 并与 baseline killset 比较；
 * 预期 killset 与 baseline 一致且 compare 判定 ACCEPT。
 *
 * 用法：
 *   node .../tdd-eval/tools/verify-fixed-universe.mjs --sample <id>
 */
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  EVAL_ROOT,
  REPO_ROOT,
  SAMPLES_DIR,
  applyPatch,
  ensureDir,
  linkNodeModules,
  loadSampleMeta,
  parseVitestSummary,
  readJson,
  run,
  runScopedTests,
  toPosix,
  writeJson,
} from "./lib.mjs";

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

function overlayDir(from, to) {
  ensureDir(to);
  for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, ent.name);
    const dst = path.join(to, ent.name);
    if (ent.isDirectory()) overlayDir(src, dst);
    else {
      ensureDir(path.dirname(dst));
      fs.copyFileSync(src, dst);
    }
  }
}

function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const sampleId = args.sample ? String(args.sample) : null;
  if (!sampleId) {
    console.error("Usage: node .../tdd-eval/tools/verify-fixed-universe.mjs --sample <id>");
    process.exit(2);
  }
  const meta = loadSampleMeta(sampleId);
  const sampleDir = path.join(SAMPLES_DIR, sampleId);
  const baselinePath = path.join(EVAL_ROOT, "out", "baseline", sampleId, "killset.json");
  if (!fs.existsSync(baselinePath)) {
    console.error(`baseline killset missing: ${toPosix(path.relative(REPO_ROOT, baselinePath))}`);
    process.exit(2);
  }
  const outDir = path.join(EVAL_ROOT, "out", "optimization", "verify");
  ensureDir(outDir);
  const killsetPath = path.join(outDir, `${sampleId}.json`);
  const certPath = path.join(outDir, `${sampleId}-cert.json`);
  const fixedDir = path.join(os.tmpdir(), `tdd-eval-fixed-verify-${sampleId}-${Date.now()}`);
  try {
    extractBaseTo(meta.base_commit, fixedDir);
    const apply = applyPatch(fixedDir, path.join(sampleDir, "oracle", "impl.patch"));
    if (apply.status !== 0) throw new Error(`impl patch apply failed: ${apply.output.slice(-1000)}`);
    overlayDir(path.join(sampleDir, "oracle", "files", "tests"), fixedDir);
    linkNodeModules(fixedDir);

    const compatRun = runScopedTests(fixedDir, meta.entry_test_files);
    const compatSummary = parseVitestSummary(compatRun.output);
    if (compatRun.status !== 0) {
      console.log(JSON.stringify({ ok: false, sample_id: sampleId, stage: "compatibility", summary: compatSummary, output_tail: compatRun.output.slice(-2000) }, null, 2));
      process.exit(1);
    }

    const auditScript = path.join(EVAL_ROOT, "tools", "mutation-audit.mjs");
    const auditRes = run(
      process.execPath,
      [
        auditScript,
        "--workdir",
        fixedDir,
        "--mutate",
        meta.mutation_scope.join(","),
        "--test-files",
        meta.entry_test_files.join(","),
        "--out",
        killsetPath,
      ],
      { cwd: REPO_ROOT, timeout: 25 * 60 * 1000, maxBuffer: 120 * 1024 * 1024 }
    );
    if (auditRes.status !== 0) {
      console.log(JSON.stringify({ ok: false, sample_id: sampleId, stage: "mutation", output_tail: auditRes.output.slice(-2000) }, null, 2));
      process.exit(1);
    }
    const ks = readJson(killsetPath);
    const baseline = readJson(baselinePath);
    const compareScript = path.join(EVAL_ROOT, "tools", "compare-killset.mjs");
    const cmpRes = run(process.execPath, [compareScript, baselinePath, killsetPath, "--out", certPath], {
      cwd: REPO_ROOT,
      timeout: 120000,
    });
    const cert = readJson(certPath);
    const equal =
      cert.regressed_count === 0 &&
      cert.gained_count === 0 &&
      cert.baseline.kill_set_size === cert.candidate.kill_set_size;
    const result = {
      ok: cmpRes.status === 0 && equal,
      sample_id: sampleId,
      compatibility: { passed: true, summary: compatSummary },
      baseline: { path: toPosix(path.relative(REPO_ROOT, baselinePath)), sha256: sha256File(baselinePath), kill_set_size: baseline.kill_set.length },
      fixed_universe: { kill_set_size: ks.kill_set.length, killset_path: toPosix(path.relative(REPO_ROOT, killsetPath)), summary: ks.summary },
      compare: { verdict: cert.verdict, equal_to_baseline: equal, regressed_count: cert.regressed_count, gained_count: cert.gained_count, cert_path: toPosix(path.relative(REPO_ROOT, certPath)) },
    };
    writeJson(path.join(outDir, `${sampleId}-result.json`), result);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  } finally {
    removeDirSafe(fixedDir);
  }
}

main();