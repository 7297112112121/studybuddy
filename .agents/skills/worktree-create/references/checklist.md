# worktree-create 创建自检清单

## 脚本自动项(new-worktree.sh 自检输出 PASS)

- [ ] 主树执行
- [ ] 分支/树名占用与 TaskView 双查(`git worktree list` + TaskView 编号未准出/未准入在途,pending 允许)
- [ ] 基分支拉齐(基分支与 origin 对齐,新分支起点为 `origin/<基分支>`)
- [ ] 分配记录行已登记(.worktree-ports,含 docs 树记录行)
- [ ] .env 五项与端口/库名一致:BETTER_AUTH_URL、DATABASE_URL、AGENT_STORAGE_URL、AGENT_SERVICE_URL、REDIS_URL(业务树;docs 树不适用)
- [ ] 依赖安装:pnpm install --frozen-lockfile 与 agent-service 内 uv sync --system-certs(docs 树可暂缓)
- [ ] 业务树数据库迁移且种子账户已写入(海渝,docs 树不适用)
- [ ] 分支已推送且 TaskView 已登记 pending 任务(dependabot 不适用)

## 人工核对项

- [ ] 分支类型与流程路线已按研发流程纪律映射表核对,准入依据齐备
- [ ] 分支名、一句话内容、基分支、负责人经开发者确认(非 master 基分支有明确批准)
- [ ] 属主窗口冲突检查:无其他活跃树正在修改 src/db/migrations/ 与 src/config/routes.ts(全局公共文件管控细则见 references/全局公共文件管控.md)
- [ ] 汇报已输出(树路径/分支/基分支/端口/库名/负责人;新树首次调试前手工改 .vscode/launch.json 的 --port)
- [ ] 资源纪律已随汇报传达:仅人工在场调试的树起 dev server/agent-service,其余树只跑测试不起服务;next build 不跨树并行;docs/studybuddyui 类树不起服务、可暂缓 pnpm install