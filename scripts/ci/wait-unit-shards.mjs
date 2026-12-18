/**
 * 单测分片等待（ADR-0048）：报告合并作业轮询 Unit tests 各分片直至全部完成。
 *
 * 环境变量：GITHUB_TOKEN / GITHUB_REPOSITORY / GITHUB_RUN_ID / UNIT_SHARD_TOTAL。
 * 任一分片未成功即非零退出。
 */

const REPO = process.env.GITHUB_REPOSITORY ?? "";
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const RUN_ID = process.env.GITHUB_RUN_ID ?? "";
const SHARDS = Number(process.env.UNIT_SHARD_TOTAL ?? "6");
const POLL_INTERVAL_MS = 3000;
const TIMEOUT_MS = 20 * 60 * 1000;

function expectedJobs() {
  const names = [];
  for (let shard = 1; shard <= SHARDS; shard += 1) {
    names.push(`Unit tests (${shard}/${SHARDS})`);
  }
  return names;
}

async function listJobs() {
  const jobs = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/actions/runs/${RUN_ID}/jobs?per_page=100&page=${page}`,
      {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "studybuddy-ci",
        },
      },
    );
    if (!response.ok) {
      throw new Error(`查询 run jobs 失败: HTTP ${response.status}`);
    }
    const data = await response.json();
    const batch = data.jobs ?? [];
    jobs.push(...batch);
    if (batch.length < 100) {
      return jobs;
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const expected = expectedJobs();
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const jobs = await listJobs();
    const byName = new Map(jobs.map((job) => [job.name, job]));
    const failed = expected.filter((name) => {
      const job = byName.get(name);
      return job?.status === "completed" && job.conclusion !== "success";
    });
    if (failed.length > 0) {
      for (const name of failed) {
        console.error(`单测分片失败: ${name} (${byName.get(name).conclusion})`);
      }
      process.exit(1);
    }
    const pending = expected.filter(
      (name) => byName.get(name)?.status !== "completed",
    );
    if (pending.length === 0) {
      return;
    }
    if (Date.now() > deadline) {
      console.error(`等待超时，未完成分片: ${pending.join(", ")}`);
      process.exit(1);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

await main();
