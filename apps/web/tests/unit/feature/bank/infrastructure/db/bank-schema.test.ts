/**
 * 题库表定义单测(锁定用例:表名/列集/索引名逐字取自 bank-schema.ts 与
 * 迁移 20261216164225_worried_celestials 建表语句——改动即有意变更,须
 * 同步本测试);落库真值归接口轨真依赖承接。
 */
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { bankQuestion } from "@/db/schema";

/** 列清单转 name -> column 映射,便于按列断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const { columns } = getTableConfig(table);
  return Object.fromEntries(columns.map((c) => [c.name, c]));
}

describe("bank_question 表", () => {
  const config = getTableConfig(bankQuestion);
  const cols = columnMap(bankQuestion);

  it("表名为 bank_question,列集恰为 11 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("bank_question");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "answer",
      "chapter",
      "created_at",
      "id",
      "key_points",
      "options",
      "question_type",
      "stem",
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

  it("userId 为 notNull 文本列(账号隔离归属)", () => {
    expect(cols["user_id"]?.notNull).toBe(true);
    expect(cols["user_id"]?.columnType).toBe("PgText");
  });

  it("questionType 为 notNull 文本列(取值域由域校验约束,非 DB 枚举)", () => {
    expect(cols["question_type"]?.notNull).toBe(true);
    expect(cols["question_type"]?.columnType).toBe("PgText");
    expect(cols["question_type"]?.hasDefault).toBe(false);
  });

  it("stem 与 answer 为 notNull 文本列", () => {
    for (const name of ["stem", "answer"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgText");
    }
  });

  it("options 与 key_points 为可空 jsonb(仅选择题/简答题必带)", () => {
    for (const name of ["options", "key_points"]) {
      expect(cols[name]?.notNull, name).toBe(false);
      expect(cols[name]?.columnType, name).toBe("PgJsonb");
    }
  });

  it("subject 与 chapter 为 notNull 文本列(分组索引键)", () => {
    for (const name of ["subject", "chapter"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgText");
    }
  });

  it("created_at / updated_at 为 notNull 带时区时间戳且默认当前时刻", () => {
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

  it("索引 bank_question_user_subject_chapter 为 (user_id, subject, chapter) 复合列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "bank_question_user_subject_chapter",
    );
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) => {
      // 1.0 RC:索引列包装为 config 对象或列实例,取列名归一
      const wrapped = c as { name?: string; column?: { name: string } };
      return wrapped.name !== undefined ? wrapped.name : wrapped.column!.name;
    });
    expect(idxCols).toEqual(["user_id", "subject", "chapter"]);
  });

  it("无 DB 级唯一约束与外键(追加不覆盖语义由 service 层承载)", () => {
    expect(config.foreignKeys ?? []).toHaveLength(0);
    expect(config.columns.filter((c) => c.isUnique)).toHaveLength(0);
  });
});
