/**
 * 联网搜索工具行种子迁移查证(AXY-58):两键齐备、toolGroupKey 指向
 * web_search、默认启用、ownerId system、category internal;真依赖 PG
 * (compose.dev.yaml),期望值独立于被测层。
 */
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/config/db";
import { tool } from "@/db/schema";

// 与 python 侧 registry/agent_tools 真值表逐字对齐
const WEB_SEARCH_TOOL_KEYS = ["web_search", "web_fetch"];

afterAll(async () => {
  await db.$client.end();
});

describe("web_search 工具行种子迁移(tests/migrations/web-search-tools)", () => {
  it("两键齐备且组键/默认启用/属主/类目符合种子契约", async () => {
    const rows = await db
      .select()
      .from(tool)
      .where(inArray(tool.key, WEB_SEARCH_TOOL_KEYS));
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.toolGroupKey).toBe("web_search");
      expect(row.enabled).toBe(true);
      expect(row.ownerId).toBe("system");
      expect(row.category).toBe("internal");
    }
    expect(rows.map((row) => row.key).sort()).toEqual(
      [...WEB_SEARCH_TOOL_KEYS].sort(),
    );
  });
});
