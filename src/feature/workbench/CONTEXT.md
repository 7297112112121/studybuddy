# workbench 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:本域无 validation.ts、无 requests.ts,不定义端点与界限常量
- 数据表:本域无独立表(无 infrastructure 目录)
- 错误码:无独立错误码文件
- 本域特有纪律与技术债:
  - 现状为占位承接:`src/feature/workbench/presentation/components/WorkbenchScreen.tsx` 自述「工作台正式设计未做,整屏为占位承接,正式设计落地时整块替换」
  - 会话展示数据经 authClient 会话 store 订阅(`authClient.useSession`),本屏不重复判会话(未登录由 (app) 布局守卫先行承接)
  - 退出登录与日历入口已由全局应用壳承接(导航栏右端退出 + 「日程安排」段位),本屏只剩承接内容
  - docs/dev/adr 无 workbench/工作台关键词命中,无本域专属 ADR
- 未决项:工作台正式设计未做(整屏待替换)
- 页面路由:`ROUTES.workbench = "/workbench"`;无 workbench 相关 API_ROUTES 条目
