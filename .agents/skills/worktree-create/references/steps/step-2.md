# 步骤 2：开发者确认

编号分配:feat 用故事池 AXY-N;其余类型经 `node scripts/ai-state/replay.mjs next-id <TYPE>` 重放取 max+1(TYPE ∈ FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,见研发流程纪律编号表)。

向开发者报齐:分支名(feat/AXY-N-<slug> | docs/DOC-N-<slug> | chore/skill/ci/ui/fix/refactor/perf:<TYPE>-N-<name>)、基分支(默认 master,非 master 属特殊必要须开发者明确批准)、流程路线核对结论(映射表对应行)、一句话工作内容、负责人、预计端口/库名;故事类凭 `replay.mjs ready` 可准入队列准入,非故事类按映射表核对准入依据;确认通过才进入步骤 3。
