/**
 * 文件作用:管家触达域(AXY-30)的 drizzle 表定义;wire 契约在
 * src/feature/butler-outreach/validation.ts(校验单一真源)。限频与未读
 * 状态是 Next 侧业务数据(C-02 裁决:归属侧=Next PG,ADR-0034 一致),
 * 管家实例与会话本体在框架存储(python 侧),本表以用户 id 为键。
 */
import { snakeCase, text, timestamp } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 管家触达记录,user 1:1(引导触达聚合,proposal 5.1)。
 *
 * 限频判定(C-03 裁决:自然周=周一 00:00 起、Asia/Shanghai)以
 * lastDeliveredAt 在编排层折算周期,不存周期键(派生值不入库);
 * 补投核对(C-04 裁决:机械时间戳核对)复用 lastDeliveredAt 作投递锚。
 *
 * 未读语义(设计裁定):未读=自上次查看后存在新触达投递,即
 * lastDeliveredAt 非空且(lastReadAt 为空或 lastDeliveredAt > lastReadAt);
 * 与管家日常回复消息无关(AC-3 范围=主动开口消息可看见)。
 */
export const butlerOutreach = pgTable("butler_outreach", {
  // 归属用户,即触达状态机(proposal 5.3)的宿主
  userId: text().primaryKey(),
  // 最近一次触达投递时间戳;NULL=从未投递(可触达初态)
  lastDeliveredAt: timestamp({ withTimezone: true }),
  // 用户最近一次点开管家会话时间;NULL=从未读过(点开即标记)
  lastReadAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
