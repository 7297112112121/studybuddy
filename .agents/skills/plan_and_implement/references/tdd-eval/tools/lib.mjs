import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const EVAL_ROOT = path.resolve(TOOLS_DIR, "..");

function findRepoRoot(start) {
  let cur = start;
  while (true) {
    if (fs.existsSync(path.join(cur, ".git"))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return path.resolve(start, "../../../../..");
    cur = parent;
  }
}

export const REPO_ROOT = findRepoRoot(EVAL_ROOT);
export const SAMPLES_DIR = path.join(EVAL_ROOT, "samples");
export const OUT_DIR = path.join(EVAL_ROOT, "out");
export const BASELINE_DIR = path.join(OUT_DIR, "baseline");
export const WORK_DIR = path.join(OUT_DIR, "work");

export function toPosix(p) {
  return p.split(path.sep).join("/");
}

/**
 * 安全删除目录：先移除 Windows junction/symlink（node_modules 链接），
 * 避免 rmSync 递归跟随链接或 EPERM。
 */
export function removeDir(dir) {
  if (!fs.existsSync(dir)) return;
  const nm = path.join(dir, "node_modules");
  try {
    if (fs.existsSync(nm) && fs.lstatSync(nm).isSymbolicLink()) {
      fs.unlinkSync(nm);
    }
  } catch {
    try {
      fs.rmdirSync(nm);
    } catch {
      // ignore
    }
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
}

export function relFromRepo(p) {
  return toPosix(path.relative(REPO_ROOT, p));
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

export function loadIndex() {
  return readJson(path.join(SAMPLES_DIR, "index.json"));
}

export function loadSampleMeta(sampleId) {
  return readJson(path.join(SAMPLES_DIR, sampleId, "meta.json"));
}

export function loadOracleProvenance(sampleId) {
  return readJson(
    path.join(SAMPLES_DIR, sampleId, "oracle", "provenance.json"),
  );
}

export function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    cwd: opts.cwd || REPO_ROOT,
    env: { ...process.env, ...(opts.env || {}) },
    encoding: "utf8",
    maxBuffer: opts.maxBuffer || 100 * 1024 * 1024,
    timeout: opts.timeout || 0,
    shell: false,
  });
  return {
    status: result.status,
    signal: result.signal,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    output: `${result.stdout || ""}${result.stderr || ""}`,
    error: result.error ? String(result.error.message || result.error) : null,
  };
}

export function runGit(args, opts = {}) {
  return run("git", args, { cwd: REPO_ROOT, ...opts });
}

/**
 * 用 base_commit 的 git archive 在 workdir 物化完整父提交快照（无 .git 目录）。
 */
export function materializeBase(baseCommit, workdir) {
  removeDir(workdir);
  ensureDir(workdir);
  const archive = execFileSync("git", ["archive", "--format=tar", baseCommit], {
    cwd: REPO_ROOT,
    maxBuffer: 400 * 1024 * 1024,
  });
  const rel = relFromRepo(workdir);
  const tar = spawnSync("tar", ["-xf", "-", "-C", rel], {
    cwd: REPO_ROOT,
    input: archive,
    maxBuffer: 50 * 1024 * 1024,
  });
  if (tar.status !== 0) {
    throw new Error(
      `tar extract failed (${tar.status}): ${String(tar.stderr || "")}`,
    );
  }
}

export function linkNodeModules(workdir) {
  const src = path.join(REPO_ROOT, "node_modules");
  const dst = path.join(workdir, "node_modules");
  if (fs.existsSync(dst)) return;
  fs.symlinkSync(src, dst, process.platform === "win32" ? "junction" : "dir");
}

export function applyPatch(workdir, patchFile) {
  if (!fs.existsSync(patchFile) || fs.statSync(patchFile).size === 0) {
    return { status: 0, output: "" };
  }
  return run("git", ["apply", "--whitespace=nowarn", patchFile], {
    cwd: workdir,
    // workdir 位于主仓库内（ignored 目录）；阻止 git 向上发现主仓库 .git，
    // 否则 git apply 会把补丁当作仓库内路径而 Skipped patch。
    env: { GIT_CEILING_DIRECTORIES: REPO_ROOT },
  });
}

export function parseVitestSummary(output) {
  const text = String(output || "");
  const pick = (label) => {
    const lines = text.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].includes(label)) {
        const m = lines[i].match(
          /(\d+)\s+failed|\|\s*(\d+)\s+passed|(\d+)\s+passed/,
        );
        return lines[i].trim();
      }
    }
    return null;
  };
  const failed = /(\d+)\s+failed/.exec(text);
  const passedMatches = [...text.matchAll(/(\d+)\s+passed/g)].map((m) =>
    Number(m[1]),
  );
  return {
    test_files_line: pick("Test Files"),
    tests_line: pick("Tests"),
    failed_count: failed ? Number(failed[1]) : 0,
    passed_count: passedMatches.length ? Math.max(...passedMatches) : 0,
    tail: text
      .split(/\r?\n/)
      .filter((l) =>
        /(Test Files|Tests|FAIL|failed|AssertionError|Error:)/i.test(l),
      )
      .slice(-12),
  };
}

export function runScopedTests(workdir, testFiles, opts = {}) {
  const args = ["scripts/run-vitest.mjs", "run", ...testFiles];
  return run(process.execPath, args, {
    cwd: workdir,
    timeout: opts.timeout || 300000,
    maxBuffer: 60 * 1024 * 1024,
  });
}

export function countTestCases(text) {
  const matches = String(text || "").match(
    /\b(?:it|test)\s*(?:\.each\s*\([^)]*\))?\s*\(/g,
  );
  return matches ? matches.length : 0;
}
