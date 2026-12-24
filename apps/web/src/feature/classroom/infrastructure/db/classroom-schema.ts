/**
 * 文件作用:课堂域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  index,
  integer,
  pgEnum,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:语言档位数据库侧枚举;词汇与 validation.ts 的 CLASSROOM_LANGUAGES
 * 单一真源对齐,新增档位须两处同步。
 */
export const classroomLanguageEnum = pgEnum("classroom_language", [
  "python",
  "javascript",
  "java",
  "cpp",
]);

/**
 * 作用:旧单一草稿表(每学生一份)。多份代码上线后留存不读写,数据不迁移;
 * 保留定义以避免迁移生成破坏性删除。
 */
export const classroomDraft = pgTable("classroom_draft", {
  userId: text().primaryKey(),
  content: text(), // 学生代码纯文本,不做格式化;可空=空内容
  language: classroomLanguageEnum().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * 作用:课堂代码表,每学生多份(用户维度一对多);名称在名下唯一(用户
 * 联合名称唯一索引),内容为纯文本可空=空内容;行存在即"已存在"状态,
 * 无删除出口,保存为覆盖式更新。
 */
export const classroomCode = pgTable(
  "classroom_code",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    name: text().notNull(), // 入库形态为去首尾空白后的名称
    content: text(),
    language: classroomLanguageEnum().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("classroom_code_user_name_unique").on(t.userId, t.name)],
);

/**
 * 作用:课堂状态行,每学生一行;承载上次打开指针(用户级偏好字段)——
 * 空值即无指针(名下无代码或从未打开),恢复时回落列表第一份。
 */
export const classroomState = pgTable("classroom_state", {
  userId: text().primaryKey(),
  lastOpenedCodeId: uuid().references(() => classroomCode.id, {
    onDelete: "restrict",
  }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * 作用:运行记录终态数据库枚举;词汇与 validation.ts 的 CLASSROOM_RUN_STATUSES
 * 单一真源对齐,新增终态须两处同步。
 */
export const classroomRunStatusEnum = pgEnum("classroom_run_status", [
  "completed",
  "timeout",
  "failed",
  "terminated",
]);

/**
 * 作用:课堂代码运行记录,追加型(写入即终态,不再修改);每份代码滚动保留
 * 最近若干次,超出淘汰最旧;输出与报错分离存放,超限截断在写入前完成;
 * 按份查询与淘汰走 code_id+创建时间索引。
 */
export const classroomRunRecord = pgTable(
  "classroom_run_record",
  {
    id: uuid().primaryKey().defaultRandom(),
    codeId: uuid()
      .notNull()
      .references(() => classroomCode.id, { onDelete: "restrict" }),
    language: classroomLanguageEnum().notNull(),
    status: classroomRunStatusEnum().notNull(),
    stdout: text(),
    stderr: text(),
    durationMs: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("classroom_run_record_code_created_idx").on(t.codeId, t.createdAt),
  ],
);
