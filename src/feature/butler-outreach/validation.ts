/**
 * 管家触达域(AXY-30)校验单一真源:触发结果动作枚举与 wire 契约(触发
 * 响应、未读查询响应);UI/服务端复验与客户端响应复验同源引用本文件。
 * 触发端点无入参(用户身份自会话切面来);编排结果以 action 枚举承载
 * (业务结果非 HTTP 错误,BR-08 前端对全部结果静默),意外异常归统一
 * 契约切面兜底码。
 */
import { z } from "zod";

/**
 * 触达编排结果动作(对照 proposal 场景):
 * delivered=S-1 首次投递;redelivered=S-5 补投;skipped_rate_limited=S-3
 * 周内已投且已开口;skipped_completed=S-4 已创建伙伴(吸收态);
 * skipped_unpublished=E-4 管家未发布;skipped_query_failed=E-3 判定
 * 查询失败保守跳过;failed=E-1/E-2 开口链路失败(已留痕)。
 */
export const BUTLER_OUTREACH_ACTIONS = [
  "delivered",
  "redelivered",
  "skipped_rate_limited",
  "skipped_completed",
  "skipped_unpublished",
  "skipped_query_failed",
  "failed",
] as const;

export type ButlerOutreachAction = (typeof BUTLER_OUTREACH_ACTIONS)[number];

/** 触发端点响应载荷。 */
export const butlerOutreachResultSchema = z.object({
  action: z.enum(BUTLER_OUTREACH_ACTIONS),
});

export type ButlerOutreachResult = z.infer<typeof butlerOutreachResultSchema>;

/** 未读查询响应载荷(未读语义见 butler-outreach-schema.ts 表注释);
    agentId 供前端把未读提示放到角色列表管家行,管家未装配为 null。 */
export const butlerOutreachUnreadSchema = z.object({
  hasUnread: z.boolean(),
  agentId: z.string().nullable(),
});

export type ButlerOutreachUnread = z.infer<typeof butlerOutreachUnreadSchema>;
