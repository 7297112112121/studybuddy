/**
 * 课堂草稿表定义锁(src/feature/classroom/infrastructure/db/classroom-schema.ts):
 * 表名/列名/枚举词汇经 drizzle 内省逐字断言,与迁移生成物同源;wire 契约
 * 在 validation(校验单一真源)。改动即有意变更,须同步本测试与迁移。
 */
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";

import { classroomDraft, classroomLanguageEnum } from "@/db/schema";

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
        enumValues?: string[];
        withTimezone?: boolean;
      }[]
    ).map((column) => [column.name, column]),
  );
}

describe("classroom_language 枚举定义", () => {
  it("枚举名与档位词汇逐字(与 validation 单一真源对齐)", () => {
    expect(classroomLanguageEnum.enumName).toBe("classroom_language");
    expect(classroomLanguageEnum.enumValues).toEqual([
      "python",
      "javascript",
      "java",
      "cpp",
    ]);
  });
});

describe("classroom_draft 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(classroomDraft).name).toBe("classroom_draft");
    expect(Object.keys(columnMap(classroomDraft))).toEqual([
      "user_id",
      "content",
      "language",
      "updated_at",
    ]);
  });

  it("主键与可空:userId 主键,content 可空(空内容语义),language/updated_at 必填", () => {
    const columns = columnMap(classroomDraft);
    expect(columns.user_id?.primary).toBe(true);
    expect(columns.content?.notNull).toBe(false);
    expect(columns.language?.notNull).toBe(true);
    expect(columns.updated_at?.notNull).toBe(true);
  });

  it("updated_at 带时区且默认当前时间", () => {
    const columns = columnMap(classroomDraft);
    expect(columns.updated_at?.hasDefault).toBe(true);
    expect(columns.updated_at?.withTimezone).toBe(true);
    expect(columns.updated_at?.columnType).toBe("PgTimestamp");
  });

  it("language 列为枚举列,词汇与枚举定义一致", () => {
    const columns = columnMap(classroomDraft);
    expect(columns.language?.columnType).toBe("PgEnumColumn");
    expect(columns.language?.enumValues).toEqual(
      classroomLanguageEnum.enumValues,
    );
  });
});
