/**
 * 公共契约 barrel(对齐 apps/web db barrel 约定):外部只从这里引用各域表
 * 契约,不得直连域文件。表定义唯一属主在各域 infrastructure/db。
 */
export * from "../feature/auth/infrastructure/db/auth-schema";
export * from "../feature/content/infrastructure/db/content-schema";
export * from "../feature/numbering/infrastructure/db/numbering-schema";
