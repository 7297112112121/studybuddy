#!/usr/bin/env node
/**
 * 从 git 历史构建 TDD 评估样本任务库。
 * 可重复运行：覆盖 .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/ 下的样本文件并重写 index.json。
 *
 * 目录约定：
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/task.md                优化阶段可见的任务描述
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/meta.json              可见元信息（base_commit、文件清单、入口测试）
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/base_snapshot/...      变更路径在父提交的代码快照（切片）
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/oracle/impl.patch      正确实现 diff（评估器专用）
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/oracle/tests.patch     正确测试 diff（评估器专用）
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/oracle/files/...       正确实现/测试完整文件（评估器专用）
 *   .agents/skills/plan_and_implement/references/tdd-eval/samples/<id>/oracle/provenance.json 来源提交与分类（评估器专用）
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const EVAL_ROOT = path.resolve(TOOLS_DIR, "..");

function findRepoRoot(start) {
  let cur = start;
  while (true) {
    if (fs.existsSync(path.join(cur, ".git"))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return path.resolve(start, "../../../../..");
    cur = parent;
  }
}

const REPO_ROOT = findRepoRoot(EVAL_ROOT);
const SAMPLES_DIR = path.join(EVAL_ROOT, "samples");

const SAMPLE_DEFS = [
  {
    id: "S1-AXY48-background-visual",
    kind: "feat",
    title: "AXY-48 背景视觉统一治理",
    source_commit: "337086675002cddc37bb8613cb81ec6a1d05671e",
    session_log_rel_home:
      ".claude/projects/d--WorkSpace-studybuddy-wt-AXY-48/3b60d31b-f227-4512-b093-b9d58b925124.jsonl",
    task: [
      "# 任务：背景视觉统一治理（AXY-48）",
      "",
      "- 类型：feat",
      "- 要求：",
      "  - 全站收敛为一套背景体系：新增共享背景承载组件与背景候选配置契约（默认候选为 stars，另支持 aurora）。",
      "  - 将 AuroraBackground 迁移到 src/components；认证布局移除极光覆盖。",
      "  - 根布局、认证布局及背景相关组件需有可运行的单元测试。",
      "- 公开契约（与隐藏验收测试对齐）：",
      "  - `src/config/background.ts`：导出 `type BackgroundCandidate = \"stars\" | \"aurora\"` 与 `const DEFAULT_BACKGROUND_CANDIDATE: BackgroundCandidate = \"stars\"`。",
      "  - `src/components/AppBackground.tsx`：默认导出 `AppBackground({ candidate?: BackgroundCandidate })`，缺省使用 `DEFAULT_BACKGROUND_CANDIDATE`；candidate=aurora 挂载 AuroraBackground（不调用 Canvas），否则挂载 StarsBackground。",
      "  - `src/components/AuroraBackground.tsx`：默认导出组件；根节点 `data-testid=\"aurora-sky\"` 同时带 `stars-sky`、`aria-hidden=\"true\"`、`pointer-events-none`；内部含 `.aurora-veil`；不渲染 `.stars-layer` 或 `[data-star-layer]`；移除 `src/feature/auth/presentation/index.ts` 的 AuroraBackground 导出及认证布局中的极光覆盖。",
      "  - `src/app/layout.tsx`：保留 metadata 字面值（title: AI 学业陪伴；description: 你的规划、任务和情绪,都在一个账号里。）；html lang=`zh-CN`、html className=`--font-geist-sans --font-geist-mono h-full antialiased`、body className=`min-h-full flex flex-col`；body 渲染 AppBackground 并保留 NextIntlClientProvider 透传 messages。",
      "  - `src/app/(auth)/layout.tsx`：保留 `metadata.robots = { index: false, follow: false }`。",
      "- 交付：完成实现并补充/通过相关单元测试；不改变既有的星点视觉语言与无障碍语义。",
    ].join("\n"),
  },
  {
    id: "S2-AXY33-stars-texture",
    kind: "fix",
    title: "AXY-33 星点背景烘焙纹理化消除输入卡顿",
    source_commit: "9395e244ca0fa9840aa6e23148954ab176301710",
    session_log_rel_home:
      ".claude/projects/d--WorkSpace-studybuddy-wt-AXY-33/eb99bdbc-c904-4c76-9f60-4c2706606d06.jsonl",
    task: [
      "# 任务：星点背景烘焙纹理化消除输入卡顿（AXY-33）",
      "",
      "- 类型：fix",
      "- 要求：",
      "  - 星点背景由大量 DOM 光源的 box-shadow 渲染改为离屏 canvas 确定性烘焙纹理，纹理层走纯 transform 动画循环。",
      "  - 烘焙失败时降级为渐变底且不渲染星层；SSR 输出空背景层以规避水合不一致。",
      "  - Props 契约与装饰层无障碍语义保持不变。",
      "- 公开契约（与隐藏验收测试对齐）：",
      "  - `src/components/StarsBackground.tsx` 导出：`export type StarLayerConfig = { count: number; size: number; duration: number }`；`export function createStarLayerTexture(config: StarLayerConfig, seed: number): string | null`；默认导出 `StarsBackground({ speed = 1, className })`。",
      "  - 烘焙：canvas 尺寸固定 2560×2000；`getContext(\"2d\")` 返回 null 时返回 null；置 `fillStyle = \"#FFF\"`；使用确定性 mulberry32 种子算法（`a|=0; a=(a+0x6d2b79f5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296`），按 count 次以 `x=Math.floor(rand()*2560)`、`y=Math.floor(rand()*2000)` 调用 `fillRect(x, y, config.size, config.size)`；最后返回 `canvas.toDataURL(\"image/png\")`。",
      "  - 三层配置 `LAYERS = [{count:700,size:1,duration:50},{count:200,size:2,duration:100},{count:100,size:3,duration:150}]`，`BASE_SEED = 0x5f3759df`，第 i 层种子为 `BASE_SEED + i`。",
      "  - 渲染结构：根节点 `data-testid=\"stars-sky\"`、`aria-hidden=\"true\"`，类含 `stars-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden`；每层渲染一个带 `data-star-layer` 的节点（共 3）和两组 `.stars-layer` 本体/副本节点（共 6），同层 backgroundImage 均为 `url(\"<dataURL>\")`，animationDuration=`${duration/speed}s`，内容尺寸 2560×2000，副本 top 2000px。",
      "  - 失败/SSR：getContext 失败时该层不渲染星层但根节点仍在；SSR 输出空背景层（不渲染 .stars-layer）。",
      "  - `src/app/globals.css` 保留 `@media (prefers-reduced-motion: reduce)` 下 `.stars-layer { animation: none }` 规则。",
      "- 交付：修复输入卡顿问题，并为新渲染产物补充/通过单元测试。",
    ].join("\n"),
  },
  {
    id: "S3-AXY34-calendar-form",
    kind: "feat",
    title: "AXY-34 日程表单与入口调整",
    source_commit: "4d21dceb1c559f208927907e073b66992f965ac4",
    session_log_rel_home:
      ".claude/projects/d--WorkSpace-studybuddy-wt-AXY-34/35d30704-efff-4217-8355-f59e607652bd.jsonl",
    task: [
      "# 任务：日程表单与入口调整（AXY-34）",
      "",
      "- 类型：feat",
      "- 要求：",
      "  - 新建入口收敛为标题右侧「新建日程」按钮（查看周时落今天，否则落周一）；移除本周未安排卡头部「新建」。",
      "  - 表单新增「启用时间范围」开关：关闭=无时间条目（时间输入禁用清空）；开启=起止均必填，新增契约校验禁止「仅开始」形态写入。",
      "  - 编辑入口收敛：有时间条目仅周视图色块可编辑；无时间条目仅本周未安排卡点行可编辑；开关初始态由条目有无时间派生；两卡行内仅保留「删除」。",
      "- 交付：完成表单/入口调整并同步相关单元测试（jsdom 测试环境可能需要 ResizeObserver 桩）。",
    ].join("\n"),
  },
];

function git(args, opts = {}) {
  return execFileSync("git", args, {
    cwd: REPO_ROOT,
    maxBuffer: 200 * 1024 * 1024,
    ...opts,
  });
}

function gitText(args) {
  return git(args).toString("utf8");
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeFileAt(baseDir, relPath, content) {
  const target = path.join(baseDir, relPath);
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, content);
}

function isTestPath(p) {
  return (
    p.startsWith("tests/") ||
    p.startsWith("e2e/") ||
    p === "vitest.config.ts" ||
    p === "playwright.config.ts"
  );
}

function isDocOrMetaPath(p) {
  return (
    p.startsWith("docs/") ||
    p.startsWith(".agents/") ||
    p.startsWith(".claude/") ||
    p.startsWith(".github/") ||
    p.startsWith("studybuddyui/") ||
    p === "AGENTS.md" ||
    p === "README.md"
  );
}

function parseNameStatus(base, source) {
  const out = gitText(["diff", "--name-status", "-M", base, source]);
  const entries = [];
  for (const line of out.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    const status = parts[0];
    if (status.startsWith("R") || status.startsWith("C")) {
      entries.push({
        status: status[0],
        score: status,
        oldPath: parts[1],
        newPath: parts[2],
      });
    } else {
      entries.push({ status: status[0], oldPath: parts[1], newPath: parts[1] });
    }
  }
  return entries;
}

function buildSample(def) {
  const base = gitText(["rev-parse", `${def.source_commit}^`]).trim();
  const source = gitText(["rev-parse", def.source_commit]).trim();
  const sampleDir = path.join(SAMPLES_DIR, def.id);
  fs.rmSync(sampleDir, { recursive: true, force: true });
  ensureDir(sampleDir);

  const entries = parseNameStatus(base, source);
  const implEntries = [];
  const testEntries = [];
  const excludedEntries = [];
  for (const e of entries) {
    const p = e.newPath;
    if (isTestPath(p)) testEntries.push(e);
    else if (isDocOrMetaPath(p)) excludedEntries.push(e);
    else implEntries.push(e);
  }

  // 父提交代码快照（仅变更路径切片；完整快照由 run-sample 经 git archive base_commit 物化）
  const snapshotDir = path.join(sampleDir, "base_snapshot");
  for (const e of [...implEntries, ...testEntries]) {
    if (e.status === "A") continue;
    const oldPath = e.oldPath;
    const buf = git(["show", `${base}:${oldPath}`]);
    writeFileAt(snapshotDir, oldPath, buf);
  }

  // 正确实现 / 正确测试 diff + 完整文件
  const oracleDir = path.join(sampleDir, "oracle");
  ensureDir(oracleDir);
  const implPaths = implEntries
    .map((e) => e.oldPath)
    .flatMap((p, i) =>
      p === implEntries[i].newPath
        ? [p]
        : [implEntries[i].oldPath, implEntries[i].newPath],
    );
  const testPaths = testEntries
    .map((e) => e.oldPath)
    .flatMap((p, i) =>
      p === testEntries[i].newPath
        ? [p]
        : [testEntries[i].oldPath, testEntries[i].newPath],
    );
  const uniq = (arr) => [...new Set(arr)];
  if (implEntries.length > 0) {
    const patch = git([
      "diff",
      "--binary",
      "--full-index",
      base,
      source,
      "--",
      ...uniq(implPaths),
    ]);
    fs.writeFileSync(path.join(oracleDir, "impl.patch"), patch);
  } else {
    fs.writeFileSync(path.join(oracleDir, "impl.patch"), "");
  }
  if (testEntries.length > 0) {
    const patch = git([
      "diff",
      "--binary",
      "--full-index",
      base,
      source,
      "--",
      ...uniq(testPaths),
    ]);
    fs.writeFileSync(path.join(oracleDir, "tests.patch"), patch);
  } else {
    fs.writeFileSync(path.join(oracleDir, "tests.patch"), "");
  }

  const implFilesDir = path.join(oracleDir, "files", "impl");
  const testFilesDir = path.join(oracleDir, "files", "tests");
  const deletedImpl = [];
  const deletedTests = [];
  for (const e of implEntries) {
    if (e.status === "D") {
      deletedImpl.push(e.oldPath);
      continue;
    }
    const buf = git(["show", `${source}:${e.newPath}`]);
    writeFileAt(implFilesDir, e.newPath, buf);
  }
  for (const e of testEntries) {
    if (e.status === "D") {
      deletedTests.push(e.oldPath);
      continue;
    }
    const buf = git(["show", `${source}:${e.newPath}`]);
    writeFileAt(testFilesDir, e.newPath, buf);
  }

  const entryTestFiles = testEntries
    .filter((e) => e.status !== "D")
    .map((e) => e.newPath)
    .filter((p) => /^tests\/unit\/.*\.test\.(ts|tsx)$/.test(p))
    .sort();
  const mutationScope = implEntries
    .filter((e) => e.status !== "D")
    .map((e) => e.newPath)
    .filter((p) => /^src\/.*\.(ts|tsx)$/.test(p))
    .sort();

  const provenance = {
    sample_id: def.id,
    kind: def.kind,
    title: def.title,
    source_commit: source,
    base_commit: base,
    extracted_at: new Date().toISOString(),
    provenance: "git-history",
    classified: {
      impl_paths: implEntries.map((e) => ({
        status: e.status,
        old_path: e.oldPath,
        new_path: e.newPath,
      })),
      test_paths: testEntries.map((e) => ({
        status: e.status,
        old_path: e.oldPath,
        new_path: e.newPath,
      })),
      excluded_paths: excludedEntries.map((e) => ({
        status: e.status,
        path: e.newPath,
      })),
      deleted_impl: deletedImpl,
      deleted_tests: deletedTests,
    },
    entry_test_files: entryTestFiles,
    mutation_scope: mutationScope,
    session_log_rel_home: def.session_log_rel_home,
    session_log_abs: path.join(os.homedir(), def.session_log_rel_home),
  };
  fs.writeFileSync(
    path.join(oracleDir, "provenance.json"),
    JSON.stringify(provenance, null, 2) + "\n",
  );

  // 可见任务描述与元信息（不含 source_commit/oracle 内容）
  fs.writeFileSync(
    path.join(sampleDir, "task.md"),
    def.task.replace("<base_commit>", base) + `\n\n- 基线提交：${base}\n`,
  );
  const meta = {
    sample_id: def.id,
    kind: def.kind,
    title: def.title,
    base_commit: base,
    task_file: "task.md",
    base_snapshot: "base_snapshot/",
    visible_paths: ["task.md", "meta.json", "base_snapshot/"],
    oracle_paths: [
      "oracle/impl.patch",
      "oracle/tests.patch",
      "oracle/files/",
      "oracle/provenance.json",
    ],
    entry_test_files: entryTestFiles,
    mutation_scope: mutationScope,
    impl_paths: implEntries.map((e) => e.newPath),
    test_paths: testEntries.map((e) => e.newPath),
    test_infra_paths: testEntries
      .map((e) => e.newPath)
      .filter((p) => !p.startsWith("tests/") && !p.startsWith("e2e/")),
  };
  fs.writeFileSync(
    path.join(sampleDir, "meta.json"),
    JSON.stringify(meta, null, 2) + "\n",
  );

  return {
    sample_id: def.id,
    kind: def.kind,
    title: def.title,
    base_commit: base,
    source_commit: source,
    dir: toPosix(path.relative(REPO_ROOT, sampleDir)),
    entry_test_files: entryTestFiles,
    mutation_scope: mutationScope,
    counts: {
      impl_files: implEntries.length,
      test_files: testEntries.length,
      excluded_files: excludedEntries.length,
    },
  };
}

function main() {
  ensureDir(SAMPLES_DIR);
  const rows = [];
  for (const def of SAMPLE_DEFS) rows.push(buildSample(def));
  const index = {
    generated_at: new Date().toISOString(),
    repo_root: toPosix(path.relative(REPO_ROOT, path.resolve(REPO_ROOT))),
    samples: rows.map((r) => {
      const { source_commit, ...visible } = r;
      return {
        ...visible,
        index_file: toPosix(
          path.relative(
            EVAL_ROOT,
            path.join(SAMPLES_DIR, r.sample_id, "meta.json"),
          ),
        ),
      };
    }),
  };
  fs.writeFileSync(
    path.join(SAMPLES_DIR, "index.json"),
    JSON.stringify(index, null, 2) + "\n",
  );
  console.log(JSON.stringify(index, null, 2));
}

main();
