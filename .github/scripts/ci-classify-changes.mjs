import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";

const REPO = process.env.GITHUB_REPOSITORY ?? "";
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const EVENT_NAME = process.env.GITHUB_EVENT_NAME ?? "";
const EVENT_PATH = process.env.GITHUB_EVENT_PATH ?? "";
const OUTPUT_FILE = process.env.GITHUB_OUTPUT;
const REF = process.env.GITHUB_SHA ?? "";
const USE_GIT_DIFF = process.env.USE_GIT_DIFF === "true";

const API_HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "studybuddy-ci",
};

function writeOutput(key, value) {
  if (!OUTPUT_FILE) {
    console.log(`${key}=${value}`);
    return;
  }
  if (value.includes("\n")) {
    const delimiter = `EOF_${key.toUpperCase()}`;
    appendFileSync(
      OUTPUT_FILE,
      `${key}<<${delimiter}\n${value}\n${delimiter}\n`,
    );
    return;
  }
  appendFileSync(OUTPUT_FILE, `${key}=${value}\n`);
}

function writeFallback() {
  writeOutput("tier", "medium");
  writeOutput("changed_src", "");
  writeOutput("changed_feature", "");
  writeOutput("agents_changed", "true");
  writeOutput("pm_changed", "true");
}

function globToRegExp(glob) {
  let source = "^";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === "*") {
      if (glob[index + 1] === "*") {
        index += 1;
        if (glob[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else if (char === "?") {
      source += "[^/]";
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  source += "$";
  return new RegExp(source);
}

function matchesAny(filePath, patterns) {
  return patterns.some((pattern) => globToRegExp(pattern).test(filePath));
}

async function loadTierConfig() {
  if (USE_GIT_DIFF) {
    return JSON.parse(readFileSync(".github/scripts/ci-tiers.json", "utf8"));
  }
  const response = await fetch(
    `https://api.github.com/repos/${REPO}/contents/.github/scripts/ci-tiers.json?ref=${REF}`,
    { headers: { ...API_HEADERS, Accept: "application/vnd.github.raw" } },
  );
  if (!response.ok) {
    throw new Error(`读取 ci-tiers.json 失败: HTTP ${response.status}`);
  }
  return JSON.parse(await response.text());
}

async function listPullRequestFiles() {
  if (USE_GIT_DIFF) {
    const base = process.env.GITHUB_BASE_REF ?? "master";
    const output = execFileSync(
      "git",
      ["diff", "--name-only", "--diff-filter=d", `origin/${base}...HEAD`],
      { encoding: "utf8" },
    );
    return output
      .split("\n")
      .filter(Boolean)
      .map((path) => ({ path, removed: false }));
  }
  const event = JSON.parse(readFileSync(EVENT_PATH, "utf8"));
  const number = event.pull_request?.number;
  if (!number) {
    throw new Error("事件载荷缺少 pull_request.number");
  }
  const files = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/pulls/${number}/files?per_page=100&page=${page}`,
      { headers: API_HEADERS },
    );
    if (!response.ok) {
      throw new Error(`读取 PR 变更文件失败: HTTP ${response.status}`);
    }
    const batch = await response.json();
    files.push(...batch);
    if (batch.length < 100) {
      break;
    }
  }
  return files.map((file) => ({
    path: file.filename,
    removed: file.status === "removed",
  }));
}

function classify(files, config) {
  if (files.length === 0) {
    return "medium";
  }
  if (files.every((file) => matchesAny(file.path, config.fileOnly))) {
    return "file-only";
  }
  const lightOrFileOnly = files.every(
    (file) =>
      matchesAny(file.path, config.fileOnly) ||
      matchesAny(file.path, config.light),
  );
  return lightOrFileOnly ? "light" : "medium";
}

async function main() {
  if (EVENT_NAME !== "pull_request") {
    writeFallback();
    console.log("非 pull_request 事件:强制 medium");
    return;
  }
  try {
    const [config, files] = await Promise.all([
      loadTierConfig(),
      listPullRequestFiles(),
    ]);
    // 档位判定只看现存文件:API 模式含 removed 文件、git-diff 模式经
    // --diff-filter=d 排除——同一 PR 两模式曾判出 medium/file-only 档位分裂,
    // gate 等待分片从未产出的 blob 报告即红(壳化 PR 首遇)。删除文件不抬档。
    const existing = files.filter((file) => !file.removed).map((f) => f.path);
    const tier = classify(existing, config);
    const changedSrc = existing.filter((path) =>
      /^(?:apps\/web\/)?src\/.*\.(ts|tsx)$/.test(path),
    );
    const changedFeature = existing.filter((path) =>
      /^(?:apps\/web\/)?src\/feature\/.*\.(ts|tsx)$/.test(path),
    );
    const agentsChanged = existing.some(
      (path) =>
        path.startsWith(".agents/") ||
        path.endsWith("scripts/ci-check-discipline-bindings.mjs"),
    );
    const pmChanged = existing.some((path) =>
      matchesAny(path, config.pm ?? []),
    );

    writeOutput("tier", tier);
    writeOutput("changed_src", changedSrc.join("\n"));
    writeOutput("changed_feature", changedFeature.join("\n"));
    writeOutput("agents_changed", agentsChanged ? "true" : "false");
    writeOutput("pm_changed", pmChanged ? "true" : "false");
    console.log(
      `变更分级: tier=${tier} files=${files.length} src=${changedSrc.length} feature=${changedFeature.length} pm=${pmChanged}`,
    );
  } catch (error) {
    console.log(`分级失败，兜底 medium: ${error.message}`);
    writeFallback();
  }
}

await main();
