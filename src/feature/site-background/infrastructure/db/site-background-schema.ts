/**
 * 文件作用:站点背景配置域的 drizzle 表定义;单例行承载全站默认背景与
 * 动画开关,候选业务键值域以 src/config/background 为单一来源。
 */
import {
  boolean,
  integer,
  snakeCase,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:站点背景配置,全站唯一单例行(主键恒为 1);记录不存在时呈现层
 * 按出厂回退取值(星点候选 + 动画关),管理员面板与全站呈现同一回退语义。
 */
export const siteBackgroundConfig = pgTable("site_background_config", {
  id: integer().primaryKey(),
  candidate: text().notNull(),
  animationEnabled: boolean().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
