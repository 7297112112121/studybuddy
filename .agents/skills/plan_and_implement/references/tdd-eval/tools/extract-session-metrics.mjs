#!/usr/bin/env node
/**
 * 从本地 AI session 日志（Claude Code JSONL）或 CLI JSON 输出提取 token / 轮次指标。
 *
 * 用法：
 *   node .agents/skills/plan_and_implement/references/tdd-eval/tools/extract-session-metrics.mjs <jsonl|dir|json> [--out <json>]
 *
 * 输出字段（JSON）：
 *   tokens: { input, output, cache_read, cache_creation, total }
 *   assistant_turns: 去重后的 assistant message 数
 *   tool_calls: 去重后的 tool_use 数
 *   test_runs: 识别到的测试命令执行次数
 *   failed_test_runs: 其中判定失败/报错的次数
 *   repair_rounds: 修复轮次（= failed_test_runs，测试失败后的修复轮计数口径）
 *   files: 来源文件与 sha256
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function sha256File(file) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex");
}

function contentToText(content) {
  if (content == null) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (typeof c === "string") return c;
        if (c && typeof c === "object") {
          if (typeof c.text === "string") return c.text;
          if (typeof c.content === "string") return c.content;
          if (Array.isArray(c.content)) return contentToText(c.content);
          return JSON.stringify(c);
        }
        return String(c);
      })
      .join("\n");
  }
  if (typeof content === "object") {
    if (typeof content.text === "string") return content.text;
    if (content.content != null) return contentToText(content.content);
    return JSON.stringify(content);
  }
  return String(content);
}

function addUsage(target, usage) {
  if (!usage || typeof usage !== "object") return;
  target.input += num(usage.input_tokens);
  target.output += num(usage.output_tokens);
  target.cache_read += num(
    usage.cache_read_input_tokens ?? usage.cache_read_tokens,
  );
  target.cache_creation += num(
    usage.cache_creation_input_tokens ?? usage.cache_creation_tokens,
  );
}

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

const TEST_CMD_RE =
  /(?:(?:^|[;&|]\s*)(?:npm|pnpm|yarn)\s+(?:run\s+)?test(?::[a-z-]+)?\b)|(?:\bnode\s+\S*run-vitest\.mjs\b)|(?:\b(?:npx\s+)?vitest\s+(?:run|watch)\b)|(?:\bstryker\s+run\b)|(?:\bplaywright\s+test\b)/i;

const FAIL_RE =
  /\b(?:Test Files|Tests)\s+\d+\s+failed\b|\b\d+\s+failed\b[\s\S]{0,40}\b(?:passed|Tests)\b|Failed Tests|AssertionError|^\s*FAIL\s/m;

function analyzeJsonl(file) {
  const lines = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  const assistantById = new Map();
  const toolUses = new Map();
  const toolResults = new Map();

  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    // 兼容单条 assistant message 记录；仅处理 type 为 assistant/user 的会话条目，
    // 忽略 api-request-blob 等请求快照（其中嵌套的历史 message 不是独立轮次）
    const msg = entry && entry.message;
    if (
      entry &&
      entry.type === "assistant" &&
      msg &&
      msg.role === "assistant"
    ) {
      const key = msg.id || entry.uuid || `msg-${assistantById.size}`;
      if (!assistantById.has(key)) {
        assistantById.set(key, { usage: msg.usage || null });
      } else if (!assistantById.get(key).usage && msg.usage) {
        assistantById.get(key).usage = msg.usage;
      }
      if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && block.type === "tool_use" && block.id) {
            toolUses.set(block.id, {
              id: block.id,
              name: block.name,
              input: block.input || {},
            });
          }
        }
      }
    }
    if (
      entry &&
      entry.type === "user" &&
      msg &&
      msg.role === "user" &&
      Array.isArray(msg.content)
    ) {
      for (const block of msg.content) {
        if (block && block.type === "tool_result" && block.tool_use_id) {
          toolResults.set(block.tool_use_id, {
            is_error: Boolean(block.is_error),
            text: contentToText(block.content),
          });
        }
      }
    }
  }

  const tokens = { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
  for (const item of assistantById.values()) addUsage(tokens, item.usage);
  tokens.total =
    tokens.input + tokens.output + tokens.cache_read + tokens.cache_creation;

  let testRuns = 0;
  let failedTestRuns = 0;
  const testCommands = [];
  for (const use of toolUses.values()) {
    if (!/^(?:bash|powershell)$/i.test(String(use.name || ""))) continue;
    const cmd = String(
      (use.input && (use.input.command ?? use.input.cmd)) || "",
    );
    if (!TEST_CMD_RE.test(cmd)) continue;
    testRuns += 1;
    const result = toolResults.get(use.id);
    const text = result ? result.text : "";
    const failed = Boolean(result && result.is_error) || FAIL_RE.test(text);
    if (failed) failedTestRuns += 1;
    testCommands.push({
      tool_use_id: use.id,
      command: cmd.slice(0, 400),
      failed,
      is_error: result ? result.is_error : null,
      result_excerpt: text
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .slice(-6)
        .join("\n")
        .slice(0, 600),
    });
  }

  return {
    tokens,
    assistant_turns: assistantById.size,
    tool_calls: toolUses.size,
    test_runs: testRuns,
    failed_test_runs: failedTestRuns,
    repair_rounds: failedTestRuns,
    test_commands: testCommands,
  };
}

function analyzeCliJson(file) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const tokens = { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
  const usage =
    data.usage ||
    data.total_token_usage ||
    (data.result && data.result.usage) ||
    null;
  if (usage) addUsage(tokens, usage);
  for (const k of [
    "input_tokens",
    "output_tokens",
    "cache_read_input_tokens",
    "cache_creation_input_tokens",
  ]) {
    if (typeof data[k] === "number" && !usage) addUsage(tokens, data);
  }
  tokens.total =
    tokens.input + tokens.output + tokens.cache_read + tokens.cache_creation;
  const turns = num(
    data.num_turns ??
      data.turns ??
      data.assistant_turns ??
      (Array.isArray(data.turns) ? data.turns.length : 0),
  );
  return {
    tokens,
    assistant_turns: turns,
    tool_calls: num(data.tool_calls),
    test_runs: num(data.test_runs),
    failed_test_runs: num(data.failed_test_runs),
    repair_rounds: num(data.repair_rounds ?? data.failed_test_runs),
    test_commands: [],
  };
}

function collectFiles(input) {
  const stat = fs.statSync(input);
  if (stat.isDirectory()) {
    return fs
      .readdirSync(input)
      .filter((f) => f.endsWith(".jsonl") || f.endsWith(".json"))
      .map((f) => path.join(input, f))
      .sort();
  }
  return [input];
}

function main() {
  const args = process.argv.slice(2);
  let input = null;
  let out = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") out = args[++i];
    else if (!input) input = args[i];
  }
  if (!input) {
    console.error(
      "Usage: node .agents/skills/plan_and_implement/references/tdd-eval/tools/extract-session-metrics.mjs <jsonl|dir|json> [--out <json>]",
    );
    process.exit(2);
  }
  const abs = path.resolve(input);
  if (!fs.existsSync(abs)) {
    console.error(`Input not found: ${abs}`);
    process.exit(2);
  }
  const files = collectFiles(abs);
  const total = {
    tokens: { input: 0, output: 0, cache_read: 0, cache_creation: 0, total: 0 },
    assistant_turns: 0,
    tool_calls: 0,
    test_runs: 0,
    failed_test_runs: 0,
    repair_rounds: 0,
    test_commands: [],
  };
  const sources = [];
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8").trim();
    const isSingleJson =
      (file.endsWith(".json") && !file.endsWith(".jsonl")) ||
      (raw.startsWith("{") && !raw.includes("\n{"));
    let m;
    if (isSingleJson) {
      try {
        m = analyzeCliJson(file);
      } catch {
        m = analyzeJsonl(file);
      }
    } else {
      m = analyzeJsonl(file);
    }
    for (const k of ["input", "output", "cache_read", "cache_creation"]) {
      total.tokens[k] += m.tokens[k] || 0;
    }
    total.tokens.total += m.tokens.total || 0;
    total.assistant_turns += m.assistant_turns || 0;
    total.tool_calls += m.tool_calls || 0;
    total.test_runs += m.test_runs || 0;
    total.failed_test_runs += m.failed_test_runs || 0;
    total.repair_rounds += m.repair_rounds || 0;
    total.test_commands.push(...(m.test_commands || []));
    sources.push({
      path: file,
      sha256: sha256File(file),
      assistant_turns: m.assistant_turns,
      test_runs: m.test_runs,
      failed_test_runs: m.failed_test_runs,
    });
  }
  const result = {
    generated_at: new Date().toISOString(),
    source_files: sources,
    ...total,
    metric_definitions: {
      tokens:
        "去重 assistant message.id 后累加 input/output/cache_read/cache_creation tokens；total 为四项之和",
      assistant_turns: "去重后的 assistant message 数（≈模型轮次）",
      test_runs: "识别到的测试/变异/E2E 命令执行次数",
      failed_test_runs: "测试命令输出判定失败或工具返回 is_error 的次数",
      repair_rounds: "修复轮次口径 = failed_test_runs（红→改→绿的失败轮计数）",
    },
  };
  const json = JSON.stringify(result, null, 2) + "\n";
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, json);
    console.log(
      JSON.stringify(
        {
          ok: true,
          out,
          summary: {
            tokens: result.tokens,
            assistant_turns: result.assistant_turns,
            tool_calls: result.tool_calls,
            test_runs: result.test_runs,
            failed_test_runs: result.failed_test_runs,
            repair_rounds: result.repair_rounds,
          },
        },
        null,
        2,
      ),
    );
  } else {
    process.stdout.write(json);
  }
}

main();
