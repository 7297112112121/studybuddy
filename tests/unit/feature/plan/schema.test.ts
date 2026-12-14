/**
 * plan 表定义单测(drizzle 表配置直测,锁定用例:改动即有意变更,须同步本测试):
 * 断言值逐字取自 src/feature/plan/infrastructure/db/plan-schema.ts 与
 * 迁移 20261213151317_icy_overlord 的建表语句。
 */
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { plan } from "@/db/schema";

describe("plan 表定义", () => {
  const config = getTableConfig(plan);

  it("表名为 plan，列集恰为 5 列（snake_case 烘焙）", () => {
    expect(config.name).toBe("plan");
    const names = config.columns.map((c) => c.name).sort();
    expect(names).toEqual([
      "created_at",
      "id",
      "name",
      "updated_at",
      "user_id",
    ]);
  });

  it("可空性：id/userId/name/createdAt/updatedAt notNull", () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    for (const col of ["id", "user_id", "name", "created_at", "updated_at"]) {
      expect(byName[col]?.notNull, col).toBe(true);
    }
  });

  it("时间列均为 timestamptz（withTimezone）", () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    expect(byName["created_at"]?.getSQLType()).toBe("timestamp with time zone");
    expect(byName["updated_at"]?.getSQLType()).toBe("timestamp with time zone");
  });

  it("索引 plan_user 为 (user_id) 单列", () => {
    const idx = config.indexes.find((i) => i.config.name === "plan_user");
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) =>
      // 1.0 RC：索引列包装为 config 对象或列实例，取列名归一
      "name" in c ? c.name : (c as { column: { name: string } }).column.name,
    );
    expect(idxCols).toEqual(["user_id"]);
  });

  it("无 DB 级 FK（跨聚合归属由 service 层保证）", () => {
    expect(config.foreignKeys ?? []).toHaveLength(0);
  });
});
