# 步骤 3:自检与汇报

- 核对脚本自检输出:无 FAIL 才继续;有 FAIL 先修复再继续,禁跳过关键检查(登记缺失按 `node scripts/taskview/register.mjs --task-id <TYPE-N> --slug <slug> --branch <branch>` 补齐);
- 逐项核对 [../checklist.md](../checklist.md) 的人工核对项;
- 属主窗口冲突检查:无其他活跃树正在修改 src/db/migrations/ 与 src/config/routes.ts(全局公共文件管控细则见 references/全局公共文件管控.md);
- 汇报:树路径/分支/基分支/端口/库名/负责人;新树首次调试前手工改 .vscode/launch.json 的 --port;
- 资源纪律随汇报传达:仅人工在场调试的树起 dev server/agent-service,其余树只跑测试不起服务;next build 不跨树并行;docs/studybuddyui 类树不起服务、可暂缓 pnpm install。
