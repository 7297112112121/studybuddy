# 步骤 4:分层落盘与验证计划

## 分层判据(本项目实际层级)

| 层级 | 判据 | 承载位置 | 入库方式 |
| --- | --- | --- | --- |
| L0 会话临时 | 仅本任务有用 | 不落盘 | 随会话消亡 |
| L1 纪律短条目 | 每次必读、≤3 行约束 | `.agents/rules/` 或 `AGENTS.md` | 候选晋级,SKILL-N/DOC-N 分支 |
| L2 模板/技能细则 | 流程类、按需加载 | 对应技能 references/templates | 候选晋级,经 skill_optimize/skill_create |
| L3 新技能 | 独立可复用的新流程 | `.agents/skills/<name>/` | 候选晋级,经 skill_create |
| L4 候选库 | 证据待复检/未达晋级阈 | `.agents/skills/product_retro/retro/candidates.md` | 本地不入库,步骤 5 复检 |

## 落盘动作(仅以下两个位置)

1. `.agents/skills/product_retro/retro/<YYYY-MM-DD>-<TASK-ID>.md`:按 [templates/retro-report.md](../../templates/retro-report.md) 写复盘报告;
2. `.agents/skills/product_retro/retro/candidates.md`:按 [templates/candidate-rule.md](../../templates/candidate-rule.md) 追加候选条目。

除以上两个文件,本技能不写任何文件;`.agents/skills/product_retro/retro/` 已在 `.gitignore`,禁提交入库。

## 验证计划

每条候选给:

- **验证方式**:下一任务命中观察 / 指标对比(CI 往返次数、澄清轮次、返工轮次、报告 token 量);
- **预期信号**:命中后应出现的可检事实(如「收口前跑 pre-close-check.sh 一行结论」);
- **复检时点**:下一次同链路任务收束或周期巡检。
