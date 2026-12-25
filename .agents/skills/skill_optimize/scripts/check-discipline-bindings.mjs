#!/usr/bin/env node
// 纪律绑定校验:SKILL.md frontmatter discipline 字段声明引入的规则文件,与 .agents/rules/ 下实际文件全名对比。
// 情况一:discipline 声明 A 文件,但 .agents/rules/ 下无 A 文件 → 报「A 文件实际不存在」,校验不通过;
// 情况二:.agents/rules/ 下有 B 文件但无任何技能声明 → 无报错无提示,校验通过。
// 用法:node .agents/skills/skill_optimize/scripts/check-discipline-bindings.mjs [--warn]
//   --warn  只报告不退出非零
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const repoRoot = process.cwd();
const warnMode = process.argv.includes("--warn");
const RULES_DIR = ".agents/rules";
const SKILLS_DIR = ".agents/skills";
const errors = [];

// .agents/rules 下的实际文件名(顶层 .md)
const rulesDir = join(repoRoot, RULES_DIR);
const rulesFiles = new Set(
  existsSync(rulesDir)
    ? readdirSync(rulesDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith(".md"))
        .map((e) => e.name)
    : [],
);

// 收集所有 SKILL.md 的 discipline 字段
function* walkMd(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkMd(full);
    else if (entry.name.endsWith(".md")) yield full;
  }
}

if (existsSync(join(repoRoot, SKILLS_DIR))) {
  for (const file of walkMd(join(repoRoot, SKILLS_DIR))) {
    if (!/(^|\/)SKILL\.md$/.test(file.split(/[/\\]/).join("/"))) continue;
    const rel = file
      .slice(repoRoot.length + 1)
      .split(/[/\\]/)
      .join("/");
    const fm = readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) continue;
    const lines = fm[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!/^discipline:\s*$/.test(lines[i])) continue;
      for (let j = i + 1; j < lines.length; j++) {
        const item = lines[j].match(/^\s*-\s*(.+?)\s*$/);
        if (!item) break;
        const name = item[1].replace(/[「」*]/g, "").trim();
        if (!name) continue;
        if (!rulesFiles.has(name))
          errors.push(
            `${rel}: discipline 声明的规则文件实际不存在:${RULES_DIR}/${name}`,
          );
      }
      break;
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
