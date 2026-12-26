/**
 * 公共契约 barrel（design「数据模型」节放置约定）：依赖规则 5
 * 「人人可读、写入仅属主」——外部只从这里引用各业务域表契约，不得直连域文件。
 * 各域表定义在 src/<域>/infrastructure/db/<域>-schema.ts（auth 同构）。
 */
export * from "../feature/agent-publish/infrastructure/db/agent-publish-schema";
export * from "../feature/agent-publish/infrastructure/db/grading-binding-schema";
export * from "../feature/auth/infrastructure/db/auth-schema";
export * from "../feature/bank/infrastructure/db/bank-schema";
export * from "../feature/calendar/infrastructure/db/calendar-schema";
export * from "../feature/chat/infrastructure/db/chat-schema";
export * from "../feature/calendar/infrastructure/db/timetable-schema";
export * from "../feature/classroom/infrastructure/db/classroom-schema";
export * from "../feature/dispatch/infrastructure/db/dispatch-rule-schema";
export * from "../feature/model-config/infrastructure/db/model-config-schema";
export * from "../feature/observability/infrastructure/db/observability-schema";
export * from "../feature/plan/infrastructure/db/plan-schema";
export * from "../feature/practice/infrastructure/db/practice-schema";
export * from "../feature/preset-agent/infrastructure/db/preset-agent-schema";
export * from "../feature/site-background/infrastructure/db/site-background-schema";
export * from "../feature/tool/infrastructure/db/tool-schema";
export * from "../feature/workbench/infrastructure/db/workbench-schema";
