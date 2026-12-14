#!/usr/bin/env node
// 纪律绑定校验:具体纪律文件路径只出现在 AGENTS.md「纪律绑定」段,技能只声明纪律依赖 id。
// 检查 1:AGENTS.md 绑定段——id 唯一、路径相对、路径文件存在;
// 检查 2:.agents/skills/** 零硬编码纪律路径(B 类白名单除外:docs/product/、docs/dev/AXY-、docs/intro.md、docs/bugfix/、docs/refactor/);
// 检查 3:技能「纪律依赖」声明的 id 均已在绑定段登记。
// 用法:node scripts/check-discipline-bindings.mjs [--warn]  (--warn 只报告不退出非零)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const repoRoot = process.cwd();
const warnMode = process.argv.includes("--warn");
const errors = [];

function* walkMd(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkMd(full);
    else if (entry.name.endsWith(".md")) yield full;
  }
}

if (!existsSync(join(repoRoot, "AGENTS.md"))) {
  errors.push("AGENTS.md 不存在:纪律绑定唯一入口缺失");
} else {
  // ---------- 检查 1:AGENTS.md「纪律绑定」段 ----------
  const lines = readFileSync(join(repoRoot, "AGENTS.md"), "utf8").split(
    /\r?\n/,
  );
  const ids = new Map();
  let inSection = false;
  let foundSection = false;
  for (const line of lines) {
    if (/^#{1,4}\s.*纪律绑定/.test(line)) {
      inSection = true;
      foundSection = true;
      continue;
    }
    if (inSection && /^#{1,4}\s/.test(line)) break; // 段结束于下一个标题
    if (!inSection) continue;
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*[^|]*\|\s*$/);
    if (!m) continue;
    const [, id, path] = m;
    if (/^[-:\s|]+$/.test(id) || id === "id") continue; // 表头/分隔行
    if (ids.has(id)) errors.push(`AGENTS.md 纪律绑定 id 重复:${id}`);
    if (/^([a-zA-Z]:[\\/]|\/)/.test(path)) {
      errors.push(`AGENTS.md 纪律绑定路径必须相对项目根:${id} → ${path}`);
    } else if (!existsSync(join(repoRoot, path))) {
      errors.push(`AGENTS.md 纪律绑定文件不存在:${id} → ${path}`);
    }
    ids.set(id, path);
  }
  if (!foundSection) errors.push("AGENTS.md 无「纪律绑定」段");
  if (foundSection && ids.size === 0)
    errors.push("AGENTS.md「纪律绑定」段条目为零");

  // ---------- 检查 2 + 3:扫描技能目录 ----------
  const B_WHITELIST = [
    /^docs\/product\//,
    /^docs\/dev\/AXY-/,
    /^docs\/intro\.md$/,
    /^docs\/bugfix\//,
    /^docs\/refactor\//,
  ];
  const skillsDir = join(repoRoot, ".agents", "skills");
  if (existsSync(skillsDir)) {
    for (const file of walkMd(skillsDir)) {
      const rel = relative(repoRoot, file).split(sep).join("/");
      const text = readFileSync(file, "utf8");

      // 检查 2:docs/...md 硬编码(B 类白名单放行)
      for (const [, up, p] of text.matchAll(
        /(?<!\/)((?:\.\.[\\/])+)?(docs[\\/][^\s)`\]】]*\.md)/g,
      )) {
        const norm =
          (up ?? "").replace(/\.\.[\\/]/g, "") + p.replace(/\\/g, "/");
        if (B_WHITELIST.some((re) => re.test(norm))) continue;
        errors.push(
          `${rel}: 技能中出现纪律/项目路径硬编码:${norm}(绑定收口 AGENTS.md「纪律绑定」段)`,
        );
      }

      // 检查 3:「纪律依赖：id1、id2」声明的 id 必须已绑定
      for (const d of text.matchAll(
        /纪律依赖\*{0,2}[：:]\s*([^（(。；;\n]+)/g,
      )) {
        for (const token of d[1].split(/[、,，]/)) {
          const id = token.replace(/[「」*\s]/g, "");
          if (id && !ids.has(id)) {
            errors.push(`${rel}: 技能声明的纪律 id 未在 AGENTS.md 绑定:${id}`);
          }
        }
      }
    }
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
