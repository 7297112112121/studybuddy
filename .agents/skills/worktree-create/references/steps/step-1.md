# 步骤 1:准入核对与开发者确认

- 按[研发流程纪律](../../../../rules/研发流程纪律.md)分支流程映射表核对本分支类型的流程路线与准入依据:feat 凭 story 批准(未批准即停——story 澄清与落盘先行于建树,见 product_story 分支衔接),fix/refactor 凭对应类型技能(bug_fix/code_refactor)裁决结论,其余类型按映射表对应场景核对,不在映射内的停止执行并请示开发者;
- feat 树若有待准入(pending)任务,确认它在可准入队列中放行(依赖真源是事件流 `deps_declared`,ready 已按 deps 图判定——上游全准出才可准入,阻塞任务附原因):`node scripts/ai-state/replay.mjs ready`;
- 编号:feat 用故事池 AXY-N;其余类型可经 `node scripts/ai-state/replay.mjs next-id <TYPE>` 预查(TYPE ∈ FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,见研发流程纪律编号表),也可在 new-worktree.sh 中省略编号由脚本自动取号;
- 向开发者报齐:分支名(`feat/AXY-N-<slug>` | `docs/DOC-N-<slug>` | `<prefix>:<TYPE>-N-<name>`)、基分支(默认 master,非 master 属特殊必要须开发者明确批准)、流程路线核对结论(映射表对应行)、一句话工作内容、负责人、预计端口/库名(脚本自动分配);故事类凭 `replay.mjs ready` 可准入队列准入,非故事类按映射表核对准入依据;确认通过才进入步骤 2。

DoD:开发者确认分支名/基分支/内容/负责人;无同名树/分支占用冲突。
