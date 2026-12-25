/**
 * 存量一次性导入(D-07/proposal D-03):仓库 docs/ 与 .agents/ 真实文件
 * 导入 PM 独立库。前置:pnpm db:migrate 已应用迁移;重复运行幂等
 * (entry dir+name 唯一冲突跳过)。存量 AXY 故事(user-story/admin-story)除外。
 *
 * 用法:node scripts/import-existing.mjs [仓库根目录,默认上级]
 * 环境变量:DATABASE_URL(必填)。
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import postgres from "postgres";

const DOC_DIRS = [
  "docs/adr",
  "docs/refactor",
  "docs/bugfix",
  "docs/test",
  "docs/other",
  "docs/admin-dev",
  "docs/user-dev",
  "docs/item",
];
const TEXT_EXT = new Set([
  ".md",
  ".mjs",
  ".sh",
  ".sql",
  ".json",
  ".yaml",
  ".yml",
  ".ts",
  ".tsx",
  ".css",
]);

function isTextFile(name) {
  return [...TEXT_EXT].some((ext) => name.endsWith(ext));
}

/** 递归收集目录下文本文件(相对路径列表) */
async function walk(dir, base) {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const item of entries) {
    const full = join(dir, item.name);
    if (item.isDirectory()) {
      out.push(...(await walk(full, base)));
    } else if (isTextFile(item.name)) {
      out.push(relative(base, full).split(sep).join("/"));
    }
  }
  return out;
}

async function main() {
  const repoRoot = process.argv[2] ?? join(process.cwd(), "..", "..");
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("缺少 DATABASE_URL");
    process.exit(1);
  }
  const client = postgres(databaseUrl, { max: 1 });
  let docCount = 0;
  let packageCount = 0;
  let fileCount = 0;
  try {
    // 文档类:目录下每个文件一个 doc entry(名称=相对路径去掉扩展名)
    for (const dir of DOC_DIRS) {
      const files = await walk(join(repoRoot, dir), join(repoRoot, dir));
      for (const rel of files) {
        const name = rel.replace(/\.[^.]+$/, "");
        const content = await readFile(join(repoRoot, dir, rel), "utf8");
        const inserted = await insertDoc(client, dir, name, content);
        if (inserted) docCount += 1;
        fileCount += inserted ? 1 : 0;
      }
    }
    // docs 根散件:docs 直下文件(无子路径)一个 doc entry,dir=docs/root
    const rootFiles = (
      await walk(join(repoRoot, "docs"), join(repoRoot, "docs"))
    ).filter((rel) => !rel.includes("/"));
    for (const rel of rootFiles) {
      const name = rel.replace(/\.[^.]+$/, "");
      const content = await readFile(join(repoRoot, "docs", rel), "utf8");
      if (await insertDoc(client, "docs/root", name, content)) {
        docCount += 1;
        fileCount += 1;
      }
    }
    // 技能包:每个技能一个 package entry,包内文件按相对路径
    const skillsRoot = join(repoRoot, ".agents", "skills");
    let skills;
    try {
      skills = (await readdir(skillsRoot, { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name);
    } catch {
      skills = [];
    }
    for (const skill of skills) {
      const skillDir = join(skillsRoot, skill);
      const files = await walk(skillDir, skillDir);
      const skillId = crypto.randomUUID();
      const inserted = await insertPackage(
        client,
        ".agents/skills",
        skill,
        skillId,
      );
      if (!inserted) continue;
      packageCount += 1;
      for (const rel of files) {
        const content = await readFile(join(skillDir, rel), "utf8");
        const path = rel === "SKILL.md" ? "SKILL.md" : rel;
        await client`
          INSERT INTO file (id, entry_id, path, content, updated_at)
          VALUES (${crypto.randomUUID()}, ${skillId}, ${path}, ${content}, now())
          ON CONFLICT DO NOTHING`;
        fileCount += 1;
      }
    }
    // .agents 根散件:rules/prompt/mcp 目录下根级文件一个 doc entry,dir=.agents/<子目录>
    const agentsDirs = [".agents/rules", ".agents/prompt", ".agents/mcp"];
    for (const agentsDir of agentsDirs) {
      const dirFiles = (
        await walk(join(repoRoot, agentsDir), join(repoRoot, agentsDir))
      ).filter((rel) => !rel.includes("/"));
      for (const rel of dirFiles) {
        const name = rel.replace(/\.[^.]+$/, "");
        const content = await readFile(join(repoRoot, agentsDir, rel), "utf8");
        if (await insertDoc(client, agentsDir, name, content)) {
          docCount += 1;
          fileCount += 1;
        }
      }
    }
    console.log(
      `导入完成:doc=${docCount} package=${packageCount} file=${fileCount}(已存在的 entry 跳过)`,
    );
  } finally {
    await client.end();
  }
}

async function insertDoc(client, dir, name, content) {
  const rows = await client`
    INSERT INTO entry (id, dir, name, type, status, version, created_by, updated_by, created_at, updated_at)
    VALUES (${crypto.randomUUID()}, ${dir}, ${name}, 'doc', 'active', 1, 'import', 'import', now(), now())
    ON CONFLICT (dir, name) DO NOTHING
    RETURNING id`;
  if (rows.length === 0) {
    return false;
  }
  await client`
    INSERT INTO file (id, entry_id, path, content, updated_at)
    VALUES (${crypto.randomUUID()}, ${rows[0].id}, 'content.md', ${content}, now())`;
  return true;
}

async function insertPackage(client, dir, name, id) {
  const rows = await client`
    INSERT INTO entry (id, dir, name, type, status, version, created_by, updated_by, created_at, updated_at)
    VALUES (${id}, ${dir}, ${name}, 'package', 'active', 1, 'import', 'import', now(), now())
    ON CONFLICT (dir, name) DO NOTHING
    RETURNING id`;
  return rows.length > 0 ? rows[0].id : null;
}

main();
