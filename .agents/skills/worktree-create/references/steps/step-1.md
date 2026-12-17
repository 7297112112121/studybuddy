# 步骤 1：重放事件流查占用/冲突

- `git fetch origin` 后重放 ai-state 事件流(`node scripts/ai-state/replay.mjs ready`,跨本地合作:以远端最新为准);feat 树若有待准入(pending)任务,确认它在可准入队列中放行(依赖真源是事件流 `deps_declared`,ready 已按 deps 图判定——上游全准出才可准入,阻塞任务附原因);
- 按[研发流程纪律](../../../../rules/研发流程纪律.md)分支流程映射表核对本分支类型的流程路线与准入依据:feat 凭 story 批准(未批准即停——story 澄清与落盘先行于建树,见 product_story 分支衔接),fix/refactor 凭对应类型技能(bug_fix/code_refactor)裁决结论,其余类型按映射表对应场景核对,不在映射内的停止执行并请示开发者;
- `git worktree list` 核对:目标分支未被任何树占用、树名(studybuddy-wt-*)不与既有树重名;
- DoD:产出「无冲突」结论,列出将占用的分支名/树名/预计端口段。
