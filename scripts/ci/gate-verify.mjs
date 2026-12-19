const REPO = process.env.GITHUB_REPOSITORY ?? "";
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const RUN_ID = process.env.GITHUB_RUN_ID ?? "";
const TIER = process.env.TIER ?? "medium";
const UNIT_SHARDS = Number(process.env.UNIT_SHARD_TOTAL ?? "6");
const E2E_SHARDS = Number(process.env.E2E_SHARD_TOTAL ?? "8");
const POLL_INTERVAL_MS = 2000;
const TIMEOUT_MS = 20 * 60 * 1000;

function expectedJobs(tier) {
  const names = [
    "Classify changes",
    "Static checks",
    "Endpoint tests",
    "Unit coverage merge",
  ];
  for (let shard = 1; shard <= UNIT_SHARDS; shard += 1) {
    names.push(`Unit tests (${shard}/${UNIT_SHARDS})`);
  }
  if (tier === "medium") {
    for (let shard = 1; shard <= E2E_SHARDS; shard += 1) {
      names.push(`E2E (${shard}/${E2E_SHARDS})`);
    }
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
    jobs.push(...(data.jobs ?? []));
    if ((data.jobs ?? []).length < 100) {
      break;
    }
  }
  return jobs;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const expected = expectedJobs(TIER);
  const deadline = Date.now() + TIMEOUT_MS;
  console.log(`校验门闸等待 tier=${TIER} 阶段作业: ${expected.join(", ")}`);

  for (;;) {
    const jobs = await listJobs();
    const byName = new Map(jobs.map((job) => [job.name, job]));
    const pending = expected.filter(
      (name) => byName.get(name)?.status !== "completed",
    );
    const failed = expected.filter((name) => {
      const job = byName.get(name);
      return job?.status === "completed" && job.conclusion !== "success";
    });
    if (failed.length > 0) {
      for (const name of failed) {
        const job = byName.get(name);
        console.error(`阶段作业失败: ${name} (${job.conclusion})`);
      }
      process.exit(1);
    }
    if (pending.length === 0) {
      console.log(`全部阶段作业通过: ${expected.length} 项`);
      return;
    }
    if (Date.now() > deadline) {
      console.error(`等待超时，未完成作业: ${pending.join(", ")}`);
      process.exit(1);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

await main();
