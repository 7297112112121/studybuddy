/**
 * drizzle 客户端单例(PM 应用连接配置件;drizzle-orm 1.0 RC)。
 * snake_case 列名已在本应用各域 schema 经 snakeCase.table 表定义时烘焙;
 * 无 .env 构建守卫:PM 独立库连接串优先读 PM_DATABASE_URL(独立数据库裁决,
 * 与 apps/web 的 DATABASE_URL 隔离),缺失回退本地 PM 库连接串,惰性连接。
 */
import { defineRelations } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";

const tables = {
  user: schema.user,
  session: schema.session,
  account: schema.account,
  verification: schema.verification,
  entry: schema.entry,
  file: schema.file,
  auditLog: schema.auditLog,
};

export const pmRelations = defineRelations(tables);

export const db: PostgresJsDatabase<typeof pmRelations> & {
  /** 底层 postgres-js 连接(drizzle() 返回值实带 $client);集成测试 teardown 用 */
  $client: postgres.Sql;
} = drizzle({
  client: postgres(
    process.env.PM_DATABASE_URL ?? "postgresql://localhost:5432/pm",
  ),
  relations: pmRelations,
});
