/**
 * 课堂草稿表定义锁(src/feature/classroom/infrastructure/db/classroom-schema.ts):
 * 表名/列名/枚举词汇经 drizzle 内省逐字断言,与迁移生成物同源;wire 契约
 * 在 validation(校验单一真源)。改动即有意变更,须同步本测试与迁移。
 */
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";

import {
  classroomCode,
  classroomDraft,
  classroomLanguageEnum,
  classroomRunRecord,
  classroomRunStatusEnum,
  classroomState,
} from "@/db/schema";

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

describe("classroom_code 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(classroomCode).name).toBe("classroom_code");
    expect(Object.keys(columnMap(classroomCode))).toEqual([
      "id",
      "user_id",
      "name",
      "content",
      "language",
      "created_at",
      "updated_at",
    ]);
  });

  it("id 为 uuid 主键且库生成默认值", () => {
    const columns = columnMap(classroomCode);
    expect(columns.id?.primary).toBe(true);
    expect(columns.id?.columnType).toBe("PgUUID");
    expect(columns.id?.hasDefault).toBe(true);
  });

  it("可空与必填:name 必填(入库为去首尾空白形态),content 可空即空内容", () => {
    const columns = columnMap(classroomCode);
    expect(columns.user_id?.notNull).toBe(true);
    expect(columns.name?.notNull).toBe(true);
    expect(columns.content?.notNull).toBe(false);
    expect(columns.language?.notNull).toBe(true);
    expect(columns.created_at?.notNull).toBe(true);
    expect(columns.updated_at?.notNull).toBe(true);
  });

  it("时间列带时区且默认当前时间", () => {
    const columns = columnMap(classroomCode);
    expect(columns.created_at?.withTimezone).toBe(true);
    expect(columns.created_at?.hasDefault).toBe(true);
    expect(columns.updated_at?.withTimezone).toBe(true);
    expect(columns.updated_at?.hasDefault).toBe(true);
  });

  it("language 列为枚举列,词汇与枚举定义一致", () => {
    const columns = columnMap(classroomCode);
    expect(columns.language?.columnType).toBe("PgEnumColumn");
    expect(columns.language?.enumValues).toEqual(
      classroomLanguageEnum.enumValues,
    );
  });

  it("名称唯一索引:user_id+name 联合,唯一且索引名逐字", () => {
    const indexes = getTableConfig(classroomCode).indexes;
    const nameUnique = indexes.find(
      (index) =>
        (index.config as { name?: string }).name ===
        "classroom_code_user_name_unique",
    );
    expect(nameUnique).toBeDefined();
    expect((nameUnique?.config as { unique?: boolean }).unique).toBe(true);
    expect(
      (nameUnique?.config as { columns?: { name: string }[] }).columns?.map(
        (column) => column.name,
      ),
    ).toEqual(["user_id", "name"]);
  });
});

describe("classroom_state 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(classroomState).name).toBe("classroom_state");
    expect(Object.keys(columnMap(classroomState))).toEqual([
      "user_id",
      "last_opened_code_id",
      "updated_at",
    ]);
  });

  it("user_id 主键,last_opened_code_id 可空(空值即无指针)", () => {
    const columns = columnMap(classroomState);
    expect(columns.user_id?.primary).toBe(true);
    expect(columns.last_opened_code_id?.notNull).toBe(false);
    expect(columns.last_opened_code_id?.columnType).toBe("PgUUID");
    expect(columns.updated_at?.notNull).toBe(true);
  });
});

describe("classroom_run_status 枚举定义", () => {
  it("枚举名与终态词汇逐字(terminated 随 AXY-42 增补,与 validation 单一真源对齐)", () => {
    expect(classroomRunStatusEnum.enumName).toBe("classroom_run_status");
    expect(classroomRunStatusEnum.enumValues).toEqual([
      "completed",
      "timeout",
      "failed",
      "terminated",
    ]);
  });
});

describe("classroom_run_record 表定义", () => {
  it("表名与列清单逐字", () => {
    expect(getTableConfig(classroomRunRecord).name).toBe(
      "classroom_run_record",
    );
    expect(Object.keys(columnMap(classroomRunRecord))).toEqual([
      "id",
      "code_id",
      "language",
      "status",
      "stdout",
      "stderr",
      "duration_ms",
      "created_at",
    ]);
  });

  it("可空与必填:codeId/language/status/durationMs 必填,stdout/stderr 可空(输出与报错分离)", () => {
    const columns = columnMap(classroomRunRecord);
    expect(columns.id?.primary).toBe(true);
    expect(columns.code_id?.notNull).toBe(true);
    expect(columns.language?.notNull).toBe(true);
    expect(columns.status?.notNull).toBe(true);
    expect(columns.duration_ms?.notNull).toBe(true);
    expect(columns.stdout?.notNull).toBe(false);
    expect(columns.stderr?.notNull).toBe(false);
  });

  it("code_id 为 uuid 引用列(跨行引用由 DB 级 FK restrict 保证)", () => {
    const columns = columnMap(classroomRunRecord);
    expect(columns.code_id?.columnType).toBe("PgUUID");
    const foreignKeys = getTableConfig(classroomRunRecord).foreignKeys;
    expect(foreignKeys.length).toBe(1);
  });

  it("created_at 带时区且默认当前时间", () => {
    const columns = columnMap(classroomRunRecord);
    expect(columns.created_at?.withTimezone).toBe(true);
    expect(columns.created_at?.hasDefault).toBe(true);
  });

  it("滚动淘汰索引:code_id+created_at 联合,索引名逐字", () => {
    const indexes = getTableConfig(classroomRunRecord).indexes;
    const codeCreated = indexes.find(
      (index) =>
        (index.config as { name?: string }).name ===
        "classroom_run_record_code_created_idx",
    );
    expect(codeCreated).toBeDefined();
    expect(
      (codeCreated?.config as { columns?: { name: string }[] }).columns?.map(
        (column) => column.name,
      ),
    ).toEqual(["code_id", "created_at"]);
  });
});
