import { defineConfig } from "drizzle-kit";

// drizzle-orm 1.0 RC:snake_case 列名在表定义处经 snakeCase.table 烘焙,
// drizzle-kit 直接按烘焙后的列名生成迁移,无需(也不再支持)config.casing。
// 独立数据库(C-01):PM 应用自有库,连接串经 DATABASE_URL 注入。
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/pm",
  },
});
