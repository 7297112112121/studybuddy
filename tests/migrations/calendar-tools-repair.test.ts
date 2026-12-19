/**
 * 日历工具行修复迁移查证(FIX-4):calendar_crud 四键齐备(含修复补插的
 * calendar_query)、行契约符合种子,且绑定日历组的 agent 均绑定整组。
 * 真依赖 PG(compose.dev.yaml),期望值独立于被测层。
 */
import { inArray, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/config/db";
import { tool } from "@/db/schema";

const CALENDAR_TOOL_KEYS = [
  "calendar_query",
  "calendar_create",
  "calendar_update",
  "calendar_delete",
];

afterAll(async () => {
  await db.$client.end();
});

describe("calendar 工具行修复迁移(tests/migrations/calendar-tools-repair)", () => {
  it("四键齐备且组键/默认启用/属主/类目符合种子契约", async () => {
    const rows = await db
      .select()
      .from(tool)
      .where(inArray(tool.key, CALENDAR_TOOL_KEYS));
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.toolGroupKey).toBe("calendar_crud");
      expect(row.enabled).toBe(true);
      expect(row.ownerId).toBe("system");
      expect(row.category).toBe("internal");
    }
    expect(rows.map((r) => r.key).sort()).toEqual(
      [...CALENDAR_TOOL_KEYS].sort(),
    );
  });

  it("绑定 calendar_crud 任一成员的 agent 均绑定整组", async () => {
    const rows = await db.execute<{ agent_id: string }>(
      sql`SELECT b.agent_id FROM agent_tool_binding b JOIN tool t ON t.id = b.tool_id WHERE t.tool_group_key = 'calendar_crud' GROUP BY b.agent_id HAVING COUNT(*) <> (SELECT COUNT(*) FROM tool WHERE tool_group_key = 'calendar_crud')`,
    );
    expect(rows).toEqual([]);
  });
});
