/**
 * classroom_code / classroom_state 迁移落库查证（AXY-37 W4-C1，design「数据
 * 模型」节）。
 *
 * 真实 Postgres（compose.dev.yaml）查库断言，覆盖迁移生成物而非表定义对象：
 * 1. information_schema.columns：classroom_code 7 列名集恰等，关键列类型与
 *    可空性（uuid PK、name notNull、content 可空、时间戳列带时区）；
 * 2. pg_indexes 含唯一索引 classroom_code_user_name_unique（user_id+name 双列）；
 * 3. classroom_state 3 列名集恰等（user_id PK、last_opened_code_id 可空 uuid）；
 * 4. classroom_state 存在指向 classroom_code 的 FK，且 ON DELETE RESTRICT
 *    （指针载体行存在性由 FK 兜底）。
 */
import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/config/db";

afterAll(async () => {
  await db.$client.end();
});

describe("classroom_code 迁移落库（tests/migrations/classroom）", () => {
  it("classroom_code 7 列名集恰等，关键列类型与可空性正确", async () => {
    const rows = await db.execute<{
      column_name: string;
      data_type: string;
      udt_name: string;
      is_nullable: string;
    }>(
      sql`SELECT column_name, data_type, udt_name, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'classroom_code'`,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.column_name, r]));

    expect(Object.keys(byName).sort()).toEqual(
      [
        "content",
        "created_at",
        "id",
        "language",
        "name",
        "updated_at",
        "user_id",
      ].sort(),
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
    expect(byName["content"]).toMatchObject({
      data_type: "text",
      is_nullable: "YES",
    });
    // 枚举列 data_type 为 USER-DEFINED,枚举名取 udt_name
    expect(byName["language"]).toMatchObject({
      data_type: "USER-DEFINED",
      udt_name: "classroom_language",
      is_nullable: "NO",
    });
    expect(byName["created_at"]?.data_type).toBe("timestamp with time zone");
    expect(byName["updated_at"]?.data_type).toBe("timestamp with time zone");
  });

  it("pg_indexes 含唯一索引 classroom_code_user_name_unique（user_id+name 双列）", async () => {
    const rows = await db.execute<{
      indexname: string;
      indexdef: string;
    }>(
      sql`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'classroom_code'`,
    );
    const target = rows.find(
      (r) => r.indexname === "classroom_code_user_name_unique",
    );
    expect(target).toBeDefined();
    expect(target?.indexdef).toContain("CREATE UNIQUE INDEX");
    expect(target?.indexdef).toContain("user_id");
    expect(target?.indexdef).toContain("name");
  });
});

describe("classroom_state 迁移落库（tests/migrations/classroom）", () => {
  it("classroom_state 3 列名集恰等，指针列可空 uuid", async () => {
    const rows = await db.execute<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(
      sql`SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'classroom_state'`,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.column_name, r]));

    expect(Object.keys(byName).sort()).toEqual(
      ["last_opened_code_id", "updated_at", "user_id"].sort(),
    );
    expect(byName["user_id"]).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName["last_opened_code_id"]).toMatchObject({
      data_type: "uuid",
      is_nullable: "YES",
    });
    expect(byName["updated_at"]?.data_type).toBe("timestamp with time zone");
  });

  it("classroom_state 存在指向 classroom_code 的 FK 且 ON DELETE RESTRICT", async () => {
    const rows = await db.execute<{
      constraint_name: string;
      delete_rule: string;
    }>(
      sql`SELECT con.constraint_name, rc.delete_rule FROM information_schema.table_constraints con JOIN information_schema.referential_constraints rc ON con.constraint_name = rc.constraint_name AND con.constraint_schema = rc.constraint_schema WHERE con.table_schema = 'public' AND con.table_name = 'classroom_state' AND con.constraint_type = 'FOREIGN KEY'`,
    );
    const target = rows.find((r) =>
      r.constraint_name.startsWith("classroom_state_last_opened_code_id"),
    );
    expect(target).toBeDefined();
    expect(target?.delete_rule).toBe("RESTRICT");
  });
});
