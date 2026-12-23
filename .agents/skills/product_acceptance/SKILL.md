---
name: product_acceptance
description: 当 plan_and_implement 实现收口完成、需要按故事验收标准做黑盒真实验收时使用——真实启动应用逐条走查验收标准(AC),产出验收矩阵与报告;验收完成后可选择 product_retro 复盘。触发语如「验收这个功能」「按验收标准验收」「执行验收技能」「真实走一遍验收」。缺陷修复归 bug_fix,实现归 plan_and_implement,AI 录制回放验收归 ai_acceptance,服务启动归 run,分支建树/收束归 worktree-create/worktree-pr,均不在本技能范围。
discipline:
  - 上下文工程纪律.md
  - 脚本黑盒纪律.md
---

# 产品验收(product_acceptance)

## 定位

SDD 故事链路验收环节:承接 plan_and_implement 的收口结果,以 story.md 的验收标准(AC)为唯一判定依据,黑盒、真实走一遍应用程序,逐条给出通过/未通过/阻塞结论与证据。本技能不写实现、不修缺陷、不改测试,只验收与汇报;验收完成后由开发者选择是否进入 product_retro 复盘,再走 worktree-pr 收束。纪律消费:上下文工程纪律、脚本黑盒纪律(各文件位于 `.agents/rules/`,缺失即停询问开发者)。

## 开始时声明

「我正在使用 product_acceptance 技能验收 <AXY-N> 的验收标准(黑盒真实验证)。」

## 硬门禁(HARD-GATE)

1. **黑盒真实门**:必须通过真实运行的应用(`run` 技能启动)从用户可见界面或公开接口实际走查;禁止以读源码、单元测试/组件测试/接口测试结果、静态检查代替真实走查,禁止桩接或 mock 业务链路。
2. **AC 全覆盖门**:逐条对照 story.md 的每条 AC 建立验收矩阵;每条至少执行一次真实验证并附证据指针;未执行或无证据不得记为通过,标记「阻塞」。
3. **真实模型授权门**:涉及 AI 对话等需要调用真实模型 API 的场景,仅在开发者明确批准后才可执行;未获批准时对应 AC 标「阻塞(待授权)」并汇报,禁止用假数据或假响应冒充通过。
4. **只验不改门**:禁止修改实现代码、测试断言、数据库结构与技能脚本;发现未通过项只记录并给出回流去向(bug_fix / plan_and_implement / product_design),不擅自修复;不擅自提交推送与分支收束。
5. **证据收敛门**:原始证据(截图/响应摘要/日志)只落本机 `reports/acceptance/<AXY-N>/`(gitignored),仓库只提交 `acceptance.md` 汇总;命令输出经窄过滤,原始大段输出不入上下文。

## 工作流

| # | 步骤 | 一句话 | 细则 |
| - | ---- | ------ | ---- |
| 1 | 物料读取与 AC 清单 | 读 story AC 与 plan 遗留项,列 AC 清单并确认验收范围与模型授权 | [references/steps/step-1.md](references/steps/step-1.md) |
| 2 | 环境与种子账户准备 | 走 run 技能启动全栈,确认种子账户可登录 | [references/steps/step-2.md](references/steps/step-2.md) |
| 3 | 逐条黑盒走查 | 对每条 AC 在真实应用里走完给定-当-则并取证 | [references/steps/step-3.md](references/steps/step-3.md) |
| 4 | 判定矩阵与报告 | 汇总通过/未通过/阻塞并落盘 acceptance.md,失败项给出回流去向 | [references/steps/step-4.md](references/steps/step-4.md) |
| 5 | 交接与复盘选择 | 汇报结论,开发者决定可选 product_retro 复盘或工作树收束 | [references/steps/step-5.md](references/steps/step-5.md) |

## 合理化对照表

| 借口 | 裁决 |
| --- | --- |
| 单测/E2E 都绿了,跳过真实走查 | 本技能存在意义就是黑盒真实走查;测试结果不能替代 AC 实证(硬门禁 1) |
| 直接读代码就能确认实现了 | 读代码不是真实验证;必须实际操作应用并留证据 |
| AI 场景没有真实调用,先用假响应当通过 | 未获授权的模型调用标「阻塞(待授权)」,不得伪造通过(硬门禁 3) |
| 发现小问题顺手修掉 | 验收只验不改,修复走 bug_fix / 回流实现(硬门禁 4) |
| 截图和日志都贴进报告 | 原始证据只落本机 reports/,仓库只留验收矩阵摘要(硬门禁 5) |

## 关联技能

- 前置:`plan_and_implement`(实现收口与 plan.md)、`run`(全栈启动)、种子数据由 `worktree-create` 建树时写入。
- 后置:可选 `product_retro` 复盘(验收完成后);分支收束走 `worktree-pr`;缺陷转 `bug_fix`。
