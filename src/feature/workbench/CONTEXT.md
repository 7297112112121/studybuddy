# workbench 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:`validation.ts` 定义卡片类型枚举、默认三卡与布局读写契约;`requests.ts` 封装 `GET/PUT /api/workbench/layout`(`API_ROUTES.workbenchLayout`)
- 数据表:`workbench_layout`(`infrastructure/db/workbench-schema.ts`,账号唯一、有序卡片类型列表;经 `src/db/schema.ts` 导出)
- 错误码:无独立错误码文件(复用统一契约码 INVALID_INPUT/UNAUTHORIZED/LOAD_FAILED/SAVE_FAILED)
- 本域特有纪律:
  - 工作台屏为组合层(`WorkbenchScreen`) + 模块根 hook(`useWorkbenchScreen`) + zustand store;默认三卡为今日安排、最近课堂、推荐练习;可添加卡片另含「课堂代码」(只读,不在默认摆放)
  - 卡片数据只读复用日历请求与选择器、课堂代码列表与按份读请求、题库推荐端点 `GET /api/bank/recommended`;课堂代码卡片只读展示上次打开代码并经 `/classroom?codeId=` 定位入口跳转;卡片不触发他域写动作
  - 每次工作台屏挂载按当前布局重新读取卡片数据;布局保存为单飞串行合并最新快照,失败保留本地布局并提示重试
  - 卡片类型增删须同步 `WORKBENCH_CARD_TYPES`、hook 标题/描述映射与屏幕渲染分支;写入按白名单去重校验,读取忽略未知类型
- 未决项:无
- 页面路由:`ROUTES.workbench = "/workbench"`;端点 `API_ROUTES.workbenchLayout`、`API_ROUTES.bankRecommended`
