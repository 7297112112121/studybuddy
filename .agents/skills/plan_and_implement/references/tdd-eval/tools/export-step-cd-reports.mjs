#!/usr/bin/env node
/**
 * 将 out/optimization 下的 C/D 结果导出为可入库的脱敏报告与证书：
 *   reports/step-c-report.json
 *   reports/step-d-report.json
 *   reports/cost-comparison.json
 *   reports/certificates/<variant>--<sample>.json
 * 不复制原始 session 日志、候选测试源码或绝对路径。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  EVAL_ROOT,
  ensureDir,
  readJson,
  toPosix,
  writeJson,
} from "./lib.mjs";

const OUT_OPT = path.join(EVAL_ROOT, "out", "optimization");
const OUT_STEP_C = path.join(EVAL_ROOT, "out", "step-c");
const REPORTS_DIR = path.join(EVAL_ROOT, "reports");

function sha256File(file) {
  if (!fs.existsSync(file)) return null;
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function sanitizeCReport(raw) {
  return {
    generated_at: raw.generated_at,
    matrix: raw.matrix,
    budget: raw.budget,
    stopped_reason: raw.stopped_reason,
    runs: (raw.runs || []).map((r) => ({
      variant: r.variant,
      sample: r.sample,
      tier: r.tier,
      action: r.action,
      reason: r.reason || null,
      status: r.status,
      gate_verdict: r.gate_verdict,
      oracle_passed: r.oracle_passed,
      valid: r.valid,
      cost_usd: r.cost_usd,
      tokens_total: r.tokens_total,
      rounds: r.rounds,
      new_tests: r.new_tests,
      red_evidence: r.red_evidence,
      mutation_status: r.mutation_status,
      kill_set_size: r.kill_set_size ?? null,
    })),
    summary: raw.summary,
  };
}

function sanitizeCertificate(cert, baselinePath, candidatePath) {
  return {
    generated_at: cert.generated_at,
    rule: cert.rule,
    baseline: {
      file: toPosix(path.relative(EVAL_ROOT, baselinePath)),
      sha256: sha256File(baselinePath),
      kill_set_size: cert.baseline ? cert.baseline.kill_set_size : null,
    },
    candidate: {
      file: toPosix(path.relative(EVAL_ROOT, candidatePath)),
      sha256: sha256File(candidatePath),
      kill_set_size: cert.candidate ? cert.candidate.kill_set_size : null,
    },
    kill_set_non_regression: cert.kill_set_non_regression,
    verdict: cert.verdict,
    regressed_count: cert.regressed_count,
    gained_count: cert.gained_count,
    regressed_mutants: cert.regressed_mutants || [],
    gained_mutants: cert.gained_mutants || [],
  };
}

function main() {
  ensureDir(path.join(REPORTS_DIR, "certificates"));

  const cPath = path.join(OUT_OPT, "c-full-report.json");
  if (fs.existsSync(cPath)) {
    writeJson(path.join(REPORTS_DIR, "step-c-report.json"), sanitizeCReport(readJson(cPath)));
  }
  const dPath = path.join(OUT_OPT, "step-d-report.json");
  if (fs.existsSync(dPath)) {
    const d = readJson(dPath);
    writeJson(path.join(REPORTS_DIR, "step-d-report.json"), d);
  }
  const costPath = path.join(OUT_OPT, "cost-comparison.json");
  if (fs.existsSync(costPath)) {
    writeJson(path.join(REPORTS_DIR, "cost-comparison.json"), readJson(costPath));
  }

  const certificates = [];
  if (fs.existsSync(OUT_STEP_C)) {
    for (const variant of fs.readdirSync(OUT_STEP_C).sort()) {
      const vDir = path.join(OUT_STEP_C, variant);
      if (!fs.statSync(vDir).isDirectory()) continue;
      for (const sample of fs.readdirSync(vDir).sort()) {
        const certPath = path.join(vDir, sample, "kill-set-certificate.json");
        if (!fs.existsSync(certPath)) continue;
        const fixedPath = path.join(vDir, sample, "fixed-universe-killset.json");
        const baselinePath = path.join(EVAL_ROOT, "out", "baseline", sample, "killset.json");
        const cert = readJson(certPath);
        const destName = `${variant}--${sample}.json`;
        writeJson(
          path.join(REPORTS_DIR, "certificates", destName),
          sanitizeCertificate(cert, baselinePath, fixedPath)
        );
        certificates.push(`certificates/${destName}`);
      }
    }
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        reports_dir: toPosix(path.relative(EVAL_ROOT, REPORTS_DIR)),
        certificates,
      },
      null,
      2
    )
  );
}

main();