/**
 * agent-publish 域校验单一真源:发布/取消发布入参契约。
 */
import { z } from "zod";

/** 发布/取消发布入参:布尔开关即唯一转换通道,重复提交幂等无效果。 */
export const adminAgentPublishSchema = z.object({
  published: z.boolean(),
});

export type AdminAgentPublishInput = z.infer<typeof adminAgentPublishSchema>;
