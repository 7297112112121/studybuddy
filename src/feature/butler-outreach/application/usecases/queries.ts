/**
 * 管家触达域读/写路径查询(AXY-30):触达记录(butler_outreach)的查改;
 * 行形供编排服务消费。表契约真源见 infrastructure/db/butler-outreach-schema.ts。
 */
import { eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/config/db";
import { butlerOutreach } from "@/db/schema";

export type ButlerOutreachRow = InferSelectModel<typeof butlerOutreach>;

/** 读归属用户的触达记录(限频/补投/未读判定取数)。 */
export async function findButlerOutreach(
  userId: string,
): Promise<ButlerOutreachRow | undefined> {
  const [row] = await db
    .select()
    .from(butlerOutreach)
    .where(eq(butlerOutreach.userId, userId))
    .limit(1);
  return row;
}

/** 写触达投递时间戳(首次投递与补投共用;行不存在则插入)。 */
export async function saveButlerOutreachDelivery(
  userId: string,
  deliveredAt: Date,
): Promise<void> {
  await db
    .insert(butlerOutreach)
    .values({ userId, lastDeliveredAt: deliveredAt })
    .onConflictDoUpdate({
      target: butlerOutreach.userId,
      set: { lastDeliveredAt: deliveredAt, updatedAt: new Date() },
    });
}

/** 写已读时间戳(lastReadAt=now;行不存在则插入)。 */
export async function saveButlerOutreachRead(userId: string): Promise<void> {
  await db
    .insert(butlerOutreach)
    .values({ userId, lastReadAt: new Date() })
    .onConflictDoUpdate({
      target: butlerOutreach.userId,
      set: { lastReadAt: new Date(), updatedAt: new Date() },
    });
}
