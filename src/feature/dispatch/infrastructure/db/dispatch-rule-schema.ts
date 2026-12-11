/**
 * 投送域的 drizzle 表定义;wire 契约在 src/feature/dispatch/validation.ts(校验
 * 单一真源)。定时投送规则是 Next 侧业务数据(ADR-0034),agent 本体与
 * 框架 schedule 记录在框架存储(python 侧),本表以框架 agent id 为键、
 * 不设外键;调度注册真值在框架 schedule 记录,簿记表只持映射。
 */
import {
  boolean,
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 定时投送规则(管理员配置,对使用该 agent 的已建会话用户生效)。
 * 触发形态字段互斥由应用层校验(BR-4/BR-8):once→onceAt;daily→time;
 * weekly→time+weekday;monthly→time+dayOfMonth。启停经风险确认(BR-3),
 * enabled 仅存目标态。
 */
export const dispatchRule = pgTable(
  "dispatch_rule",
  {
    id: text().primaryKey(),
    agentId: text().notNull(),
    // 定时形态:once/daily/weekly/monthly(闹钟式粒度,cron 折算归域内纯函数)
    scheduleMode: text().notNull(),
    // 一次性时刻(once)
    onceAt: timestamp({ withTimezone: true }),
    // 周期时刻 HH:mm(daily/weekly/monthly)
    time: text(),
    // 周几(weekly,0=周日)
    weekday: integer(),
    // 每月几号(monthly,1-31)
    dayOfMonth: integer(),
    // 动作:greet(主动开口)/report(静默执行后汇报,contentText 兼任任务指令)
    actionType: text().notNull(),
    contentText: text().notNull(),
    enabled: boolean().notNull().default(false),
    creator: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("dispatch_rule_agent").on(t.agentId)],
);

/**
 * 用户侧调度注册簿记:一条启用规则对每个已建会话用户至多一条框架
 * schedule 记录,本表持(ruleId,userId)→scheduleId 映射供对账收敛
 * (TR-02);会话建立即打标开通(S-4),schedule 真值在框架存储。
 */
export const userScheduleSync = pgTable(
  "user_schedule_sync",
  {
    ruleId: text().notNull(),
    userId: text().notNull(),
    // 框架 schedule 记录 id(公开 REST 以用户自身凭据创建)
    scheduleId: text().notNull(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("user_schedule_sync_rule_user").on(t.ruleId, t.userId),
    index("user_schedule_sync_user").on(t.userId),
  ],
);
