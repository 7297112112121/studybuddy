/**
 * 投送域表定义锁(src/feature/dispatch/infrastructure/db/dispatch-rule-schema.ts):
 * 表名/列名/索引名经 drizzle 内省逐字断言,与迁移生成物同源;wire 契约
 * 在 validation(校验单一真源)。
 */
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";

import { dispatchRule, userScheduleSync } from "@/db/schema";

/** 列内省为顺序数组,按名索引便于断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const config = getTableConfig(table);
  return Object.fromEntries(
    (
      config.columns as unknown as {
        name: string;
        primary: boolean;
        notNull: boolean;
        hasDefault: boolean;
        columnType: string;
      }[]
    ).map((column) => [column.name, column]),
  );
}

function indexNames(table: Parameters<typeof getTableConfig>[0]): string[] {
  return getTableConfig(table).indexes.map(
    (index) => (index as unknown as { config: { name?: string } }).config.name,
  ) as string[];
}

describe("dispatch_rule 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(dispatchRule).name).toBe("dispatch_rule");
    expect(Object.keys(columnMap(dispatchRule))).toEqual([
      "id",
      "agent_id",
      "schedule_mode",
      "once_at",
      "time",
      "weekday",
      "day_of_month",
      "action_type",
      "content_text",
      "enabled",
      "creator",
      "created_at",
      "updated_at",
    ]);
  });

  it("主键与必填列", () => {
    const columns = columnMap(dispatchRule);
    expect(columns.id?.primary).toBe(true);
    expect(columns.agent_id?.notNull).toBe(true);
    expect(columns.schedule_mode?.notNull).toBe(true);
    expect(columns.action_type?.notNull).toBe(true);
    expect(columns.content_text?.notNull).toBe(true);
    expect(columns.creator?.notNull).toBe(true);
    expect(columns.created_at?.notNull).toBe(true);
    expect(columns.updated_at?.notNull).toBe(true);
    expect(columns.weekday?.notNull).toBe(false);
    expect(columns.day_of_month?.notNull).toBe(false);
  });

  it("启停缺省停用(enabled 缺省 false),onceAt 带时区", () => {
    const columns = columnMap(dispatchRule);
    expect(columns.enabled?.notNull).toBe(true);
    expect(columns.enabled?.hasDefault).toBe(true);
    expect((columns.enabled as unknown as { default: unknown }).default).toBe(
      false,
    );
    expect(columns.once_at?.columnType).toBe("PgTimestamp");
  });

  it("agent 维度索引在场", () => {
    expect(indexNames(dispatchRule)).toEqual(["dispatch_rule_agent"]);
  });
});

describe("user_schedule_sync 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(userScheduleSync).name).toBe("user_schedule_sync");
    expect(Object.keys(columnMap(userScheduleSync))).toEqual([
      "rule_id",
      "user_id",
      "schedule_id",
      "synced_at",
    ]);
  });

  it("簿记列必填", () => {
    const columns = columnMap(userScheduleSync);
    expect(columns.rule_id?.notNull).toBe(true);
    expect(columns.user_id?.notNull).toBe(true);
    expect(columns.schedule_id?.notNull).toBe(true);
    expect(columns.synced_at?.notNull).toBe(true);
  });

  it("(ruleId,userId) 唯一索引与 userId 检索索引在场", () => {
    expect(indexNames(userScheduleSync)).toEqual([
      "user_schedule_sync_rule_user",
      "user_schedule_sync_user",
    ]);
  });
});
