# 步骤 1：体量审计

- 全库扫描技能文件体量(行数+字符数,字符数近似 token 量级):

```bash
for f in .agents/skills/*/references/*.md .agents/skills/*/SKILL.md; do
  echo "$(wc -m < "$f") 字符 $f"
done | sort -rn
```

- 判定阈值(拆分约定,见 skill_create step-4):
  - 单文件超约 **2k 字符** 且承载多步骤 → 必须拆 `references/steps/step-N.md`;
  - 步骤数多(≥4 步)的 workflow 型文件即使未超限也候选拆分;
  - **单用途文件**(checklist、专项指南、模板指南)不拆——一份文件只服务一个步骤/用途,读它即最小集;
  - 第三方文档真源(mem0、agentscope-skill 类)不拆——按主题整读即用;
- SKILL.md 主控一并审计:流程正文内联、与 references 重复、禁止事项与门禁重复均列为改造项;
- 上下文工程审计:重复注入已入上下文内容、跨步预读 references、与系统提示词/工具描述双真源、引导会话内热加载或切换工具形状,均列为改造项;
- DoD:产出超限清单(文件、字符量、承载步骤数、建议处置),无清单即向开发者报告「无需改造」收口。
