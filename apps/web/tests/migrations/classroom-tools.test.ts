/**
 * 课堂代码工具行种子迁移查证(AXY-39,AC-6):六键齐备、toolGroupKey 指向
 * classroom_crud(对齐 plan_crud 种子先例)、默认启用、ownerId system、
 * category internal。真依赖 PG(compose.dev.yaml),期望值独立于被测层;
 * 迁移由开发者经 drizzle-kit 生成,种子落库前本测试为红。
 */
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/config/db";
import { tool } from "@/db/schema";

// 与 python 侧 registry/test_server_classroom.py 真值表逐字对齐
const CLASSROOM_TOOL_KEYS = [
  "classroom_query",
  "classroom_create",
  "classroom_update",
  "classroom_set_language",
  "classroom_rename",
  "classroom_delete",
];

afterAll(async () => {
  await db.$client.end();
});

describe("classroom 工具行种子迁移(tests/migrations/classroom-tools)", () => {
  it("六键齐备且组键/默认启用/属主/类目符合种子契约(AC-6)", async () => {
    const rows = await db
      .select()
      .from(tool)
      .where(inArray(tool.key, CLASSROOM_TOOL_KEYS));
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.toolGroupKey).toBe("classroom_crud");
      expect(row.enabled).toBe(true);
      expect(row.ownerId).toBe("system");
      expect(row.category).toBe("internal");
    }
    expect(rows.map((r) => r.key).sort()).toEqual(
      [...CLASSROOM_TOOL_KEYS].sort(),
    );
  });
});
