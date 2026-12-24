/** 接口轨 globalSetup:真实 PG 上应用迁移(接口测试纪律:迁移由基座自理)。 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export default async function globalSetup(): Promise<void> {
  // PM 独立库+独立迁移日志 schema(与 apps/web 隔离,执行记录)
  const url =
    process.env.PM_DATABASE_URL ??
    "postgresql://studybuddy:studybuddy@localhost:5432/studybuddy_pm_w4";
  const client = postgres(url, { max: 1 });
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: "./src/db/migrations",
      migrationsSchema: "drizzle_pm",
    });
  } finally {
    await client.end();
  }
}
