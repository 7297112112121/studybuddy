---
name: ai_acceptance
description: 当需要验收 AI 功能、用录制/回放复现 AI 缺陷或在离线条件验证修复时使用——按自研 LLM 录制/回放代理与诊断包流程完成一次真实录制、零真实调用回放、授权补录与现场定位。触发语如「验收 AI 功能」「录制回放验收」「复现 AI 缺陷」「生成验收诊断包」。服务启动归 run，实现缺陷修复归 bug_fix，分支建树/收束归 worktree-create/worktree-pr，均不在本技能范围。
discipline:
  - 脚本黑盒纪律.md
---

# AI 功能验收录制回放与诊断（ai_acceptance）

## 定位

开发侧验收流程技能：把“一次真实录制、多次离线回放、必要授权补录、凭诊断包定位”的 AI 功能验收路径固化为可执行步骤。工具本体在 `.agents/skills/ai_acceptance/scripts/ai-acceptance/`，调用契约见 `scripts/README.md` 的 `ai-acceptance/cli.py` 行；本技能只写消费方式，不复制引擎实现逻辑。脚本调用遵循 `.agents/rules/脚本黑盒纪律.md`，缺失即停询问开发者。

## 开始时声明

「我正在使用 ai_acceptance 技能进行 AI 功能验收（准备/录制/回放/诊断包）。」

## 硬门禁（HARD-GATE）

1. **真实调用授权**：仅开发者明确批准真实模型 API 后才可启动 `record` / `backfill`；授权清单 `authorization.json` 只由开发者写入或确认，AI 不得自行创建/修改/提高 `max_live_calls` 或开启 `allow_backfill`，不得越过清单限定模型/场景/上游。
2. **回放零真实调用**：`replay` 模式失配或缺失必须按 fail-closed 处理并回报，不得改走 `record/backfill` 绕过、不得修改录制文件伪造命中；授权补录只在开发者批准的清单范围内进行并计入上限。
3. **操作者与用途如实标注**：人工驱动用 `--operator human`，AI 代操作用 `--operator ai`；用途取 `acceptance` 或 `ai-self-test`。真实调用超出上限或收到 `AUTHORIZATION_DENIED` 立即停止并报告。
4. **baseUrl 可恢复**：切换模型配置 `baseUrl` 指向代理前记录原值；所有录制/回放/诊断结束（或转交人工时）必须恢复原值。
5. **本机与黑盒**：脚本按 `.agents/rules/脚本黑盒纪律.md` 黑盒调用，禁止读/改 `.agents/skills/ai_acceptance/scripts/ai-acceptance/` 源码；录制、诊断材料只落本机 `reports/`（gitignored），不入库、不外发，诊断包不含密钥。

## 工作流

| 步骤 | 一句话 | 细则 |
| --- | --- | --- |
| 1 | 准备场景目录、授权清单、模型配置 baseUrl 指向代理并记录原值 | [references/steps/step-1-prepare.md](references/steps/step-1-prepare.md) |
| 2 | 启动 record 代理完成一次真实验收并核对落盘 | [references/steps/step-2-record.md](references/steps/step-2-record.md) |
| 3 | 启动 replay/backfill 离线复现、自检与授权补录 | [references/steps/step-3-replay.md](references/steps/step-3-replay.md) |
| 4 | 聚合诊断包并读取现场定位问题 | [references/steps/step-4-bundle.md](references/steps/step-4-bundle.md) |

模板：授权清单模板见 `templates/authorization.json`（占位符替换，不含真实密钥）。工具契约与全部参数以 `scripts/README.md` 为准。

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| 回放失配了，直接切 `record` 重新录一遍 | 未获授权不得真实调用；先读差异/缺失摘要回报开发者，授权后才可 `backfill` 或重录 |
| 只是把上限调大一点/开一下补录 | 授权清单只有开发者可写，AI 不得修改；超限停止并报告 |
| 读一下代理源码看匹配规则 | 违反 `.agents/rules/脚本黑盒纪律.md`；按 `scripts/README.md` 契约调用 |
| 忘了恢复模型配置 `baseUrl` | 硬门禁：验收结束前必须恢复，否则普通开发请求会误走代理 |
| 诊断包里有敏感内容，提交到仓里方便我看 | 只落本机 `reports/`，不入库、不外发 |

## 关联技能

- 前置：`run`（本树全栈启动与端口/库名读取）；分支创建由 `worktree-create` 负责。
- 后置：`worktree-pr`（分支收束）；发现工具/产品实现缺陷转 `bug_fix`，本技能不修改代码与测试。