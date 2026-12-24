/** 接口轨 globalSetup:真实 PG 上应用迁移(接口测试纪律:迁移由基座自理)。 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export default async function globalSetup(): Promise<void> {
  const url =
    process.env.DATABASE_URL ??
    "postgresql://studybuddy:studybuddy@localhost:5432/pm";
  const client = postgres(url, { max: 1 });
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: "./src/db/migrations",
    });
  } finally {
    await client.end();
  }
}
