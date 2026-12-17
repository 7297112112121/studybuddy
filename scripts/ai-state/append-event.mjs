#!/usr/bin/env node
// ai-state 事件流唯一写入通道:CI/门禁经本脚本串行追加事件,禁止人工/AI 直接编辑事件文件。
// 机制:git plumbing(fetch → 读事件 → 校验状态机 → hash-object → write-tree →
// commit-tree → force-with-lease CAS 推送),不触碰任何工作树。
// 并发:调用方 workflow 统一入 ai-state-write concurrency 串行队列;CAS 失败兜底重试。
// 用法:
//   node scripts/ai-state/append-event.mjs --type task_registered --task-id AXY-42(或 FIX-1 等 TYPE-N)\
//     [--stage 阶段说明] [--commit-sha <sha>] [--evidence-hash <hash>] [--actor <name>]
//   node scripts/ai-state/append-event.mjs --type deps_declared --task-id AXY-46 --depends-on AXY-44,AXY-45 \
//     [--actor <name>]
//   [--dry-run] [--if-absent] [--branch ai-state] [--remote origin] [--retry 5]
// --if-absent 幂等:翻转型按目标状态已达成跳过;deps_declared 按 last-wins 清单已一致跳过;
// 其余非法翻转仍拒。
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildEvent,
  depsMap,
  encodeDeps,
  EVENT_TYPES,
  eventLine,
  foldState,
  nextSeq,
  parseEventsFile,
  SHARD_FILE_RE,
  shardFor,
  validateTransition,
} from "./core.mjs";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--if-absent") args.ifAbsent = true;
    else if (a.startsWith("--")) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      args[key] = argv[++i] ?? "";
    }
  }
  if (!args.type)
    throw new Error(
      "缺少 --type(task_registered|admitted|exited|deps_declared)",
    );
  if (!args.taskId) throw new Error("缺少 --task-id(TYPE-N,如 AXY-42/FIX-1)");
  return args;
}

function git(repoRoot, args, opts = {}) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  }).trim();
}

// 读远端事件流全量:返回 { oldSha, events }
function loadStream(repoRoot, remote, branch) {
  git(repoRoot, ["fetch", remote, `refs/heads/${branch}`]);
  const oldSha = git(repoRoot, ["rev-parse", "FETCH_HEAD"]);
  const files = git(repoRoot, [
    "ls-tree",
    "-r",
    "--name-only",
    oldSha,
    "--",
    "events/",
  ])
    .split("\n")
    .filter((f) => f && SHARD_FILE_RE.test(f));
  const events = [];
  for (const file of files) {
    const text = git(repoRoot, ["show", `${oldSha}:${file}`]);
    events.push(...parseEventsFile(file, text));
  }
  return { oldSha, events };
}

// 新树 blob 写入 → 临时 index 构建 tree → commit-tree → CAS 推送
function commitAndPush(repoRoot, oldSha, shard, content, message) {
  const blob = git(repoRoot, ["hash-object", "-w", "--stdin"], {
    input: content,
  });
  const indexDir = mkdtempSync(join(tmpdir(), "ai-state-index-"));
  const indexFile = join(indexDir, "index");
  try {
    const env = { ...process.env, GIT_INDEX_FILE: indexFile };
    git(repoRoot, ["read-tree", oldSha], { env });
    git(
      repoRoot,
      ["update-index", "--add", "--cacheinfo", `100644,${blob},${shard}`],
      { env },
    );
    const tree = git(repoRoot, ["write-tree"], { env });
    return git(repoRoot, [
      ...identityArgs(repoRoot),
      "commit-tree",
      tree,
      "-p",
      oldSha,
      "-m",
      message,
    ]);
  } finally {
    rmSync(indexDir, { recursive: true, force: true });
  }
}

// 提交身份:优先仓库既有配置,缺失则注入 CI 兜底身份
function identityArgs(repoRoot) {
  try {
    git(repoRoot, ["config", "user.name"]);
    git(repoRoot, ["config", "user.email"]);
    return [];
  } catch {
    return [
      "-c",
      "user.name=ai-state-writer",
      "-c",
      "user.email=ai-state-writer@ci.invalid",
    ];
  }
}

function appendOnce(repoRoot, input, remote, branch) {
  const { oldSha, events } = loadStream(repoRoot, remote, branch);
  const spec = EVENT_TYPES[input.type];
  if (!spec) throw new Error(`未知事件类型 ${input.type}`);
  if (args.ifAbsent && input.type === "deps_declared") {
    const current = (depsMap(events).get(input.task_id) ?? []).join(",");
    if (current === input.stage) {
      console.log(
        `deps 清单已一致,跳过:${input.task_id} deps [${input.stage}]`,
      );
      process.exit(0);
    }
  } else if (
    args.ifAbsent &&
    (foldState(events).get(input.task_id) ?? null) === spec.to
  ) {
    console.log(`目标状态已达成,跳过:${input.task_id} 当前状态已是 ${spec.to}`);
    process.exit(0);
  }
  validateTransition(events, input);
  const ts = new Date().toISOString();
  const event = buildEvent(input, nextSeq(events), ts);
  const shard = shardFor(ts);
  const existing = readShard(repoRoot, oldSha, shard);
  const base = existing;
  const content =
    (base && !base.endsWith("\n") ? `${base}\n` : base) +
    `${eventLine(event)}\n`;
  return { event, oldSha, shard, content };
}

// 读取远端指定分片原文(存在则返回内容,否则空串)
function readShard(repoRoot, oldSha, shard) {
  try {
    return git(repoRoot, ["show", `${oldSha}:${shard}`]);
  } catch {
    return "";
  }
}

const repoRoot = process.cwd();
const args = parseArgs(process.argv.slice(2));
const remote = args.remote || "origin";
const branch = args.branch || process.env.AI_STATE_BRANCH || "ai-state";
const retries = Number(args.retry || "5");

const input = {
  task_id: args.taskId,
  type: args.type,
  stage: args.stage || "",
  commit_sha: args.commitSha || "",
  evidence_hash: args.evidenceHash || "",
  actor: args.actor || "ci",
};

if (args.dependsOn) {
  if (args.type !== "deps_declared") {
    throw new Error("--depends-on 仅用于 --type deps_declared");
  }
  if (input.stage) {
    throw new Error("--depends-on 与 --stage 互斥");
  }
  input.stage = encodeDeps(String(args.dependsOn).split(","), input.task_id);
}
if (args.type === "deps_declared" && !input.stage) {
  throw new Error("deps_declared 缺少 --depends-on(逗号分隔 TYPE-N 清单)");
}

let lastError;
for (let attempt = 1; attempt <= retries; attempt++) {
  try {
    const { event, oldSha, shard, content } = appendOnce(
      repoRoot,
      input,
      remote,
      branch,
    );
    if (args.dryRun) {
      console.log(`[dry-run] ${shard} <- ${eventLine(event)}`);
      process.exit(0);
    }
    const commitSha = commitAndPush(
      repoRoot,
      oldSha,
      shard,
      content,
      `chore(ai-state): ${event.type} ${event.task_id}`,
    );
    git(repoRoot, [
      "push",
      remote,
      `${commitSha}:refs/heads/${branch}`,
      `--force-with-lease=refs/heads/${branch}=${oldSha}`,
    ]);
    console.log(
      `已追加 seq=${event.seq} ${event.type} ${event.task_id} -> ${shard}(commit ${commitSha.slice(0, 12)})`,
    );
    process.exit(0);
  } catch (e) {
    lastError = e;
    const msg = String(e.message);
    const isCasRace =
      msg.includes("force-with-lease") ||
      msg.includes("fetch first") ||
      msg.includes("rejected");
    if (!isCasRace || attempt === retries) break;
    console.warn(`并发竞态(第 ${attempt} 次),重试:${msg.split("\n")[0]}`);
  }
}
console.error(String(lastError.message || lastError));
process.exit(1);
