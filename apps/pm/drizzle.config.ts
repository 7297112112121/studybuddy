import { defineConfig } from "drizzle-kit";

// drizzle-orm 1.0 RC:snake_case 列名在表定义处经 snakeCase.table 烘焙,
// drizzle-kit 直接按烘焙后的列名生成迁移,无需(也不再支持)config.casing。
// 独立数据库(C-01):PM 应用自有库,连接串经 DATABASE_URL 注入。
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  // 迁移日志独立 schema(ITEM-3 执行记录:与 apps/web 的 drizzle 日志隔离,
  // 避免共用 worktree 库时 web 日志被 PM 重放误判)
  migrations: {
    schema: "drizzle_pm",
  },
  dbCredentials: {
    // PM 独立库(独立数据库裁决):只认 PM_DATABASE_URL;不读 DATABASE_URL
    // (本机 shell 全局同名变量指向他库,污染回退链——执行记录)
    url: process.env.PM_DATABASE_URL ?? "postgresql://localhost:5432/pm",
  },
});
