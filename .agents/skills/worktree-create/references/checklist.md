# worktree-create 创建自检清单

- [ ] 主树执行(`git rev-parse --git-common-dir` 输出 `.git`)
- [ ] 事件流与 `git worktree list` 无同名树/同名分支冲突
- [ ] 分支类型与流程路线已按研发流程纪律映射表核对,准入依据齐备
- [ ] 任务编号已分配(feat 用故事池 AXY-N,其余经 replay.mjs next-id)且分支名以对应 ID 开头
- [ ] 分支名、一句话内容、基分支、负责人经开发者确认(非 master 基分支有明确批准)
- [ ] 编号任务分支已登记 task_registered(事件流 trace 含该事件;dependabot 不适用)
- [ ] 基分支已与远端拉齐(默认 master)
- [ ] 脚本输出端口/库名/基分支,与 .worktree-ports 新增记录行一致
- [ ] 新树 .env 五项与本树端口/库名一致:BETTER_AUTH_URL、DATABASE_URL、AGENT_STORAGE_URL、AGENT_SERVICE_URL、REDIS_URL
- [ ] 新树 pnpm install --frozen-lockfile 成功(docs 树可暂缓,经开发者同意);涉及 agent-service 的树另跑 uv sync
- [ ] 属主窗口冲突检查:无其他活跃树正在修改 src/db/migrations/ 与 src/config/routes.ts(全局公共文件管控细则见 references/全局公共文件管控.md)
- [ ] 汇报已输出(树路径/分支/基分支/端口/库名/负责人;新树首次调试前手工改 .vscode/launch.json 的 --port)
- [ ] 资源纪律已随汇报传达:仅人工在场调试的树起 dev server/agent-service,其余树只跑测试不起服务;next build 不跨树并行;docs/studybuddyui 类树不起服务、可暂缓 pnpm install
