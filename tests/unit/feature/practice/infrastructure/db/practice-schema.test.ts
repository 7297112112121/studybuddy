/**
 * 练习两表定义单测(锁定用例:表名/列集/约束名逐字取自 practice-schema.ts
 * 与迁移 20261217055456 建表语句——改动即有意变更,须同步本测试);
 * 落库真值归接口轨真依赖承接。
 */
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { practiceProgress, practiceWrongRecord } from "@/db/schema";

/** 列清单转 name -> column 映射,便于按列断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const { columns } = getTableConfig(table);
  return Object.fromEntries(columns.map((c) => [c.name, c]));
}

describe("practice_progress 表", () => {
  const config = getTableConfig(practiceProgress);
  const cols = columnMap(practiceProgress);

  it("表名为 practice_progress,列集恰为 9 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("practice_progress");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "answered",
      "chapter",
      "created_at",
      "id",
      "skipped",
      "status",
      "subject",
      "updated_at",
      "user_id",
    ]);
  });

  it("id 为主键的随机 uuid", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["id"]?.columnType).toBe("PgUUID");
    expect(cols["id"]?.hasDefault).toBe(true);
  });

  it("user_id/subject/chapter/status 为 notNull 文本列", () => {
    for (const name of ["user_id", "subject", "chapter", "status"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgText");
    }
  });

  it("answered/skipped 为 notNull jsonb(逐题判定集与跳过集)", () => {
    for (const name of ["answered", "skipped"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgJsonb");
    }
  });

  it("created_at/updated_at 为 notNull 带时区时间戳且默认当前时刻", () => {
    for (const name of ["created_at", "updated_at"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.hasDefault, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgTimestamp");
      expect(
        (cols[name] as { withTimezone?: boolean }).withTimezone,
        name,
      ).toBe(true);
    }
  });

  it("业务唯一约束 practice_progress_scope_unique 为 (user_id, subject, chapter)", () => {
    const unique = config.uniqueConstraints.find(
      (u) => u.name === "practice_progress_scope_unique",
    );
    expect(unique).toBeDefined();
    expect(unique!.columns.map((c) => c.name)).toEqual([
      "user_id",
      "subject",
      "chapter",
    ]);
  });

  it("无索引与外键(单行读以唯一键承载)", () => {
    expect(config.indexes).toHaveLength(0);
    expect(config.foreignKeys ?? []).toHaveLength(0);
  });
});

describe("practice_wrong_record 表", () => {
  const config = getTableConfig(practiceWrongRecord);
  const cols = columnMap(practiceWrongRecord);

  it("表名为 practice_wrong_record,列集恰为 14 列(AXY-46 增批改载荷三列)", () => {
    expect(config.name).toBe("practice_wrong_record");
    expect(config.columns.map((c) => c.name).sort()).toEqual(
      [
        "ai_result",
        "answer",
        "chapter",
        "created_at",
        "id",
        "key_points",
        "missed_key_points",
        "options",
        "question_id",
        "question_type",
        "stem",
        "subject",
        "updated_at",
        "user_answer",
        "user_id",
      ].filter((name) => name !== "updated_at"),
    );
  });

  it("id 为主键的随机 uuid;question_id 为 notNull uuid(题库引用)", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["id"]?.columnType).toBe("PgUUID");
    expect(cols["id"]?.hasDefault).toBe(true);
    expect(cols["question_id"]?.notNull).toBe(true);
    expect(cols["question_id"]?.columnType).toBe("PgUUID");
  });

  it("user_id/question_type/stem/answer/user_answer/subject/chapter 为 notNull 文本列", () => {
    for (const name of [
      "user_id",
      "question_type",
      "stem",
      "answer",
      "user_answer",
      "subject",
      "chapter",
    ]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgText");
    }
  });

  it("options 为可空 jsonb(判断题无选项快照)", () => {
    expect(cols["options"]?.notNull).toBe(false);
    expect(cols["options"]?.columnType).toBe("PgJsonb");
  });

  it("key_points/missed_key_points 为可空 jsonb,ai_result 为可空文本(主观批改载荷,客观题为 null)", () => {
    for (const name of ["key_points", "missed_key_points"]) {
      expect(cols[name]?.notNull, name).toBe(false);
      expect(cols[name]?.columnType, name).toBe("PgJsonb");
    }
    expect(cols["ai_result"]?.notNull).toBe(false);
    expect(cols["ai_result"]?.columnType).toBe("PgText");
  });

  it("created_at 为 notNull 带时区时间戳且默认当前时刻;无 updated_at(追加不更新)", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(
      (cols["created_at"] as { withTimezone?: boolean }).withTimezone,
    ).toBe(true);
    expect(cols["updated_at"]).toBeUndefined();
  });

  it("索引 practice_wrong_record_user_subject_chapter 为 (user_id, subject, chapter) 复合列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "practice_wrong_record_user_subject_chapter",
    );
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) => {
      const wrapped = c as { name?: string; column?: { name: string } };
      return wrapped.name !== undefined ? wrapped.name : wrapped.column!.name;
    });
    expect(idxCols).toEqual(["user_id", "subject", "chapter"]);
  });

  it("无唯一约束与外键(逐次追加不判重 BR-06,快照自持 BR-07)", () => {
    expect(config.foreignKeys ?? []).toHaveLength(0);
    expect(config.columns.filter((c) => c.isUnique)).toHaveLength(0);
  });
});
