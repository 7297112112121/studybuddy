/**
 * 文件作用:课堂草稿域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import { pgEnum, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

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
 * 作用:课堂草稿单表,每学生一份(user_id 主键即 1:1 约束),覆盖式保存无
 * 版本历史;行存在即"已存在"状态,从未保存=无行;空态判定锚记录不存在,
 * 与内容是否为空无关(content 可空即空内容)。
 */
export const classroomDraft = pgTable("classroom_draft", {
  userId: text().primaryKey(),
  content: text(), // 学生代码纯文本,不做格式化;可空=空内容(1.0 RC:列默认可空)
  language: classroomLanguageEnum().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
