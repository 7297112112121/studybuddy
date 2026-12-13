/**
 * plan 表迁移落库查证（AXY-40 design「数据模型」节，D-01~D-02）。
 *
 * 真实 Postgres（compose.dev.yaml）查库断言，覆盖迁移生成物而非表定义对象：
 * 1. information_schema.columns：5 列名集恰等，关键列类型与可空性（uuid PK、
 *    user_id/name text notNull、时间戳列带时区）；
 * 2. pg_indexes 含复合索引 plan_user（非唯一，单列 user_id）；
 * 3. 无 DB 级 FK（跨聚合引用按 barrel 裁决不建外键）。
 *
 * 【全红声明】迁移生成与应用由开发者执行（npm run db:generate / db:migrate），
 * 迁移未应用前本文件全部用例呈失败——此为设计期预期红，非缺陷。
 */
import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/config/db";

afterAll(async () => {
  await db.$client.end();
});

describe("plan 迁移落库（tests/migrations/plan）", () => {
  it("5 列名集恰等，关键列类型与可空性正确", async () => {
    const rows = await db.execute<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(
      sql`SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'plan'`,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.column_name, r]));

    expect(Object.keys(byName).sort()).toEqual(
      ["created_at", "id", "name", "updated_at", "user_id"].sort(),
    );
    expect(byName["id"]?.data_type).toBe("uuid");
    expect(byName["user_id"]).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName["name"]).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName["created_at"]?.data_type).toBe("timestamp with time zone");
    expect(byName["updated_at"]?.data_type).toBe("timestamp with time zone");
  });

  it("pg_indexes 含索引 plan_user（非唯一）", async () => {
    const rows = await db.execute<{
      indexname: string;
      indexdef: string;
    }>(
      sql`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'plan'`,
    );
    const target = rows.find((r) => r.indexname === "plan_user");
    expect(target).toBeDefined();
    expect(target?.indexdef).not.toContain("CREATE UNIQUE INDEX");
    expect(target?.indexdef).toContain("user_id");
  });

  it("plan 无 FOREIGN KEY 约束（跨聚合只存 ID 引用，D-01）", async () => {
    const rows = await db.execute<{ constraint_type: string }>(
      sql`SELECT constraint_type FROM information_schema.table_constraints WHERE table_schema = 'public' AND table_name = 'plan' AND constraint_type = 'FOREIGN KEY'`,
    );
    expect(rows).toHaveLength(0);
  });
});
