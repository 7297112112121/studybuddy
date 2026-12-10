/**
 * 公共契约 barrel（design「数据模型」节放置约定）：依赖规则 5
 * 「人人可读、写入仅属主」——外部只从这里引用各业务域表契约，不得直连域文件。
 * 各域表定义在 src/<域>/infrastructure/db/<域>-schema.ts（auth 同构）。
 */
export * from "../agent-guidance/infrastructure/db/agent-guidance-schema";
export * from "../agent-publish/infrastructure/db/agent-publish-schema";
export * from "../auth/infrastructure/db/auth-schema";
export * from "../calendar/infrastructure/db/calendar-schema";
export * from "../model-config/infrastructure/db/model-config-schema";
export * from "../position/infrastructure/db/position-schema";
export * from "../tool/infrastructure/db/tool-schema";
export * from "../user-role/infrastructure/db/user-role-schema";
