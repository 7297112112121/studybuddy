#!/usr/bin/env node
// 纪律绑定校验与锁定文件管理:纪律文件路径只登记于 docs/dev/纪律登记表.md,技能只声明纪律依赖 id。
// 检查 1:登记表——id 唯一、路径相对、路径文件存在;
// 检查 2:.agents/skills/** 零硬编码纪律路径(B 类白名单除外:docs/product/、docs/dev/AXY-、docs/intro.md、docs/bugfix/、docs/refactor/);
// 检查 3:技能 frontmatter discipline 列表与散文「纪律依赖」声明的 id 均已在登记表登记;
// 检查 4:孤儿——docs/dev/ 下纪律类文件名(纪律/方法/目录 结尾,非 index.md、AXY- 前缀)未登记即报错;
// 检查 5:锁定文件 discipline-lock.json 与登记表/技能声明/文件哈希一致。
// 用法:node scripts/check-discipline-bindings.mjs [--warn] [--update]
//   --warn   只报告不退出非零
//   --update 重新生成锁定文件并打印零依赖待审清单(保留或退役由开发者裁决)
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative, sep, dirname } from "node:path";

const repoRoot = process.cwd();
const warnMode = process.argv.includes("--warn");
const updateMode = process.argv.includes("--update");
const REGISTRY = "docs/dev/纪律登记表.md";
const LOCK = "discipline-lock.json";
const SKILLS_DIR = ".agents/skills";
const errors = [];

function* walkMd(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkMd(full);
    else if (entry.name.endsWith(".md")) yield full;
  }
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

// ---------- 检查 1:登记表 ----------
const ids = new Map(); // id -> path
let registryOk = false;
if (!existsSync(join(repoRoot, REGISTRY))) {
  errors.push(`纪律登记表不存在:${REGISTRY}(纪律绑定真源缺失)`);
} else {
  registryOk = true;
  const lines = readFileSync(join(repoRoot, REGISTRY), "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*[^|]*\|\s*$/);
    if (!m) continue;
    const [, id, path] = m;
    if (/^[-:\s|]+$/.test(id) || id === "id") continue; // 表头/分隔行
    if (ids.has(id)) errors.push(`纪律登记表 id 重复:${id}`);
    if (/^([a-zA-Z]:[\\/]|\/)/.test(path)) {
      errors.push(`纪律登记表路径必须相对项目根:${id} → ${path}`);
    } else if (!existsSync(join(repoRoot, path))) {
      errors.push(`纪律登记表文件不存在:${id} → ${path}`);
    }
    ids.set(id, path);
  }
  if (ids.size === 0) errors.push(`纪律登记表条目为零:${REGISTRY}`);
}

// ---------- 检查 2 + 3:扫描技能目录 ----------
const B_WHITELIST = [
  /^docs\/product\//,
  /^docs\/dev\/AXY-/,
  /^docs\/intro\.md$/,
  /^docs\/bugfix\//,
  /^docs\/refactor\//,
];
const dependents = new Map(); // id -> [声明来源(skill 名或相对路径)]
function declare(id, source) {
  if (!dependents.has(id)) dependents.set(id, []);
  const list = dependents.get(id);
  if (!list.includes(source)) list.push(source);
}
if (registryOk && existsSync(join(repoRoot, SKILLS_DIR))) {
  for (const file of walkMd(join(repoRoot, SKILLS_DIR))) {
    const rel = relative(repoRoot, file).split(sep).join("/");
    const text = readFileSync(file, "utf8");

    // 检查 2:docs/...md 硬编码(B 类白名单放行)
    for (const [, up, p] of text.matchAll(
      /(?<!\/)((?:\.\.[\\/])+)?(docs[\\/][^\s)`\]】]*\.md)/g,
    )) {
      const norm = (up ?? "").replace(/\.\.[\\/]/g, "") + p.replace(/\\/g, "/");
      if (B_WHITELIST.some((re) => re.test(norm))) continue;
      errors.push(
        `${rel}: 技能中出现纪律/项目路径硬编码:${norm}(绑定收口纪律登记表)`,
      );
    }

    const isSkillMd = /(^|\/)SKILL\.md$/.test(rel);
    const source = isSkillMd
      ? relative(join(repoRoot, SKILLS_DIR), dirname(file)).split(sep).join("/")
      : rel;
    const declared = new Set();

    // 检查 3a:SKILL.md frontmatter discipline 列表(import 式声明)
    if (isSkillMd) {
      const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (fm) {
        const lines = fm[1].split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (/^discipline:\s*$/.test(lines[i])) {
            for (let j = i + 1; j < lines.length; j++) {
              const item = lines[j].match(/^\s*-\s*(.+?)\s*$/);
              if (!item) break;
              const id = item[1].replace(/[「」*]/g, "");
              declared.add(id);
              declare(id, source);
            }
            break;
          }
        }
      }
    }

    // 检查 3b:散文「纪律依赖:id1、id2」声明(过渡兼容)
    for (const d of text.matchAll(/纪律依赖\*{0,2}[：:]\s*([^（(。；;\n]+)/g)) {
      for (const token of d[1].split(/[、,，]/)) {
        const id = token.replace(/[「」*\s]/g, "");
        if (id && !declared.has(id)) declare(id, source);
        if (id && !ids.has(id)) {
          errors.push(`${rel}: 技能声明的纪律 id 未在登记表登记:${id}`);
        }
      }
    }

    for (const id of declared) {
      if (!ids.has(id))
        errors.push(
          `${rel}: 技能 frontmatter discipline id 未在登记表登记:${id}`,
        );
    }
  }
}

// ---------- 检查 4:孤儿纪律类文件 ----------
if (registryOk) {
  const devDir = join(repoRoot, "docs", "dev");
  if (existsSync(devDir)) {
    for (const entry of readdirSync(devDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      if (entry.name === "index.md" || /^AXY-/.test(entry.name)) continue;
      if (!/(纪律|方法|目录)\.md$/.test(entry.name)) continue;
      const rel = `docs/dev/${entry.name}`;
      if (![...ids.values()].includes(rel))
        errors.push(`孤儿纪律类文件未登记:${rel}(先在纪律登记表准入)`);
    }
  }
}

// ---------- 检查 5:锁定文件一致性 ----------
// 翻转型小 PR 高频改动的文件不参与完整性哈希(如分支状态看板),否则每次看板翻转都会打红在途分支 CI;
// 该类文件仍保留 id 解析与存在性检查。
const HASH_EXCLUDE = new Set(["docs/分支状态看板.md"]);
const lockPath = join(repoRoot, LOCK);
if (registryOk) {
  const expected = { lockVersion: 1, entries: {} };
  for (const [id, path] of ids) {
    expected.entries[id] = {
      path,
      sha256: HASH_EXCLUDE.has(path) ? null : sha256(join(repoRoot, path)),
      dependents: (dependents.get(id) ?? []).sort(),
    };
  }
  const zeroDep = Object.keys(expected.entries).filter(
    (id) => expected.entries[id].dependents.length === 0,
  );
  if (updateMode) {
    writeFileSync(
      lockPath,
      JSON.stringify(
        { ...expected, generatedAt: new Date().toISOString() },
        null,
        2,
      ).concat("\n"),
    );
    console.log(`锁定文件已重新生成:${LOCK}`);
    if (zeroDep.length)
      console.warn(
        `零依赖待审(保留或退役由开发者裁决,禁止自动删除):${zeroDep.join("、")}`,
      );
  } else if (!existsSync(lockPath)) {
    errors.push(`锁定文件不存在:${LOCK}(先跑 --update 生成)`);
  } else {
    const actual = JSON.parse(readFileSync(lockPath, "utf8"));
    const canon = (entries) =>
      JSON.stringify(
        Object.keys(entries)
          .sort()
          .map((id) => [
            id,
            entries[id].path,
            entries[id].sha256,
            [...entries[id].dependents].sort(),
          ]),
      );
    if (canon(actual.entries) !== canon(expected.entries))
      errors.push(
        `锁定文件与登记表/技能声明/文件哈希不一致:${LOCK}(登记表或纪律文件改动后需 --update 重新生成)`,
      );
    if (zeroDep.length) console.warn(`零依赖待审:${zeroDep.join("、")}`);
  }
}

// ---------- 输出 ----------
if (errors.length) {
  console.error(`纪律绑定校验失败(${errors.length} 项):`);
  for (const e of errors) console.error(`  - ${e}`);
  if (warnMode) console.warn("--warn 模式:以上问题仅报告,不阻断");
  else process.exit(1);
} else {
  console.log("纪律绑定校验通过");
}
