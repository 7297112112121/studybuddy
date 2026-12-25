import { appendFileSync, existsSync, readFileSync } from "node:fs";

const summaryFile = process.env.GITHUB_STEP_SUMMARY;
if (!summaryFile) {
  process.exit(0);
}

const COVERAGE_FILE = "apps/web/coverage/coverage-summary.json";
const RESULTS_FILE = "apps/web/coverage/unit-results.json";
const MAX_FAILED_LISTED = 20;

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function formatPct(entry) {
  const pct = entry?.pct;
  return Number.isFinite(pct) ? `${pct.toFixed(2)}%` : "n/a";
}

const lines = ["## 单元测试摘要（ADR-0036）", ""];

if (existsSync(COVERAGE_FILE)) {
  const { total } = readJson(COVERAGE_FILE);
  lines.push(
    "| 覆盖率 | 语句 | 分支 | 函数 | 行 |",
    "| --- | --- | --- | --- | --- |",
    `| src/**（减白名单） | ${formatPct(total.statements)} | ${formatPct(total.branches)} | ${formatPct(total.functions)} | ${formatPct(total.lines)} |`,
    "",
  );
} else {
  lines.push("> 覆盖率产物缺失（coverage/coverage-summary.json）。", "");
}

if (existsSync(RESULTS_FILE)) {
  const results = readJson(RESULTS_FILE);
  lines.push(
    "| 用例 | 总数 | 通过 | 失败 | 跳过 |",
    "| --- | --- | --- | --- | --- |",
    `| 数量 | ${results.numTotalTests ?? "?"} | ${results.numPassedTests ?? "?"} | ${results.numFailedTests ?? "?"} | ${results.numPendingTests ?? "?"} |`,
    "",
  );

  const failed = (results.testResults ?? [])
    .flatMap((suite) => suite.assertionResults ?? [])
    .filter((test) => test.status === "failed")
    .map((test) => test.fullName);

  if (failed.length > 0) {
    lines.push(
      `**失败用例**（前 ${Math.min(failed.length, MAX_FAILED_LISTED)} 条 / 共 ${failed.length}）：`,
      "",
    );
    for (const name of failed.slice(0, MAX_FAILED_LISTED)) {
      lines.push(`- ${name}`);
    }
    lines.push("");
  }
} else {
  lines.push("> 用例结果产物缺失（coverage/unit-results.json）。", "");
}

appendFileSync(summaryFile, `${lines.join("\n")}\n`);
