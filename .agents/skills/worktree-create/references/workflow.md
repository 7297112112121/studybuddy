# worktree-create 工作流细则

## 1. 重放事件流查占用/冲突

- `git fetch origin` 后重放 ai-state 事件流(`node scripts/ai-state/replay.mjs pending` 与 `state`,跨本地合作:以远端最新为准);feat 树若有待准入(pending)任务,确认它是启动门放行的下一行(依赖真源是 docs/product/index.md 依赖列,最先满足「依赖的上游行已准出」);
- 按[研发流程纪律](../../../rules/研发流程纪律.md)分支流程映射表核对本分支类型的流程路线与准入依据:feat 凭 story 批准(未批准即停——story 澄清与落盘先行于建树,见 product_story 分支衔接),fix/refactor 凭对应类型技能(bug_fix/code_refactor)裁决结论,其余类型按映射表对应场景核对,不在映射内的停止执行并请示开发者;
- `git worktree list` 核对:目标分支未被任何树占用、树名(studybuddy-wt-*)不与既有树重名;
- DoD:产出「无冲突」结论,列出将占用的分支名/树名/预计端口段。

## 2. 开发者确认

编号分配:feat 用故事池 AXY-N;其余类型经 `node scripts/ai-state/replay.mjs next-id <TYPE>` 重放取 max+1(TYPE ∈ FIX/REF/PERF/CHORE/DOC/SKILL/CI/UI,见研发流程纪律编号表)。
向开发者报齐:分支名(feat/AXY-N-<slug> | docs/DOC-N-<slug> | chore/skill/ci/ui/fix/refactor/perf:<TYPE>-N-<name>)、流程路线核对结论(映射表对应行)、一句话工作内容、负责人、预计端口/库名;故事类凭事件流 pending 任务准入,非故事类按映射表核对准入依据;确认通过才进入步骤 3。

## 3. 建分支建树

- 先拉齐本地 master:主树停在非 master 分支时 `git fetch origin master:master`;主树在 master 则 `git pull --ff-only`;
- 跑脚本(分支创建即在此完成,禁止另行 checkout 建支):

```bash
bash .agents/skills/worktree-create/scripts/new-worktree.sh AXY-N <slug>        # feat/AXY-N-<slug>,分配端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh docs:DOC-N-<slug>   # docs/DOC-N-<slug>,纯文档树,不分端口/库
bash .agents/skills/worktree-create/scripts/new-worktree.sh chore:CHORE-N-<name> # chore/CHORE-N-<name> 等通用前缀,分配端口/库
```

- 脚本自动完成:基于最新 master 建分支与树 → 分配端口/库名/Redis db → 写 .env 五项 → 登记 .worktree-ports;
- 建树后 push 分支,远端新分支触发 create 事件自动登记 task_registered:

```bash
git push -u origin <branch>
```

- DoD:脚本输出树路径/端口/库名,无报错;分支已推送远端。

## 4. 登记核对(task_registered,全编号类型)

create 事件自动登记(ai-state-register workflow 从分支名解析 task_id,--if-absent 幂等),核对:

```bash
node scripts/ai-state/replay.mjs trace <TYPE-N>
```

漏触发才手动补偿(workflow_dispatch 兜底;与自动登记竞态时后到者跳过):

```bash
gh workflow run ai-state-register.yml -f task_id=<TYPE-N>
gh run list --workflow=ai-state-register.yml -L 1
```

workflow 运行失败按 worktree-pr 的错误对照表思路处置(重跑 workflow,禁手工编辑事件文件)。

- DoD:`replay.mjs trace <TYPE-N>` 含 task_registered 事件。

## 5. 创建自检清单

逐项核对 [checklist.md](checklist.md);任一项不过,先修复再继续。

## 6. 交接摘要与汇报

先写交接摘要 `<树根>/HANDOFF.md`(不入库、随树回收;字段清单见 AGENTS.md「多窗口并行纪律」交接摘要条):树路径/分支/端口库名、故事编号名称与 story/proposal 路径、澄清期已批准裁决、当前阶段与下一步(启动技能)、属主窗口职责与纪律依赖提示、事件流状态。

汇报:树路径、分支、Next/agent 端口、业务库与框架库名、Redis db、.env 五项核对结果、npm ci 结果;提醒新树首次调试前手工改 .vscode/launch.json 的 --port,并提醒开发者开属主窗口(新会话起手必读 HANDOFF.md)。
