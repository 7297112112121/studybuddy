/**
 * 管家触达域统一接口端点词汇(AXY-30):触发/未读查询/已读标记的 URL、
 * 方法与请求组装单一来源;本文件不触碰状态,不依赖 stores。前端对结果
 * 全静默(BR-08),失败臂由调用侧消化。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  butlerOutreachResultSchema,
  butlerOutreachUnreadSchema,
  type ButlerOutreachResult,
  type ButlerOutreachUnread,
} from "@/feature/butler-outreach/validation";

/** 触发管家主动开口编排(登录后首次进入挂点,同一登录会话仅发一次)。 */
export function triggerButlerOutreach(): Promise<
  ApiResult<ButlerOutreachResult, ApiErrorCode>
> {
  return requestContractResult(
    API_ROUTES.chatButlerOutreach,
    { method: "POST" },
    butlerOutreachResultSchema,
  );
}

/** 未读查询:hasUnread + 管家 agentId(管家行定位)。 */
export function fetchButlerOutreachUnread(): Promise<
  ApiResult<ButlerOutreachUnread, ApiErrorCode>
> {
  return requestContractResult(
    API_ROUTES.chatButlerOutreach,
    undefined,
    butlerOutreachUnreadSchema,
  );
}

/** 已读标记:点开管家会话即发(POST,无载荷)。 */
export function markButlerOutreachRead(): Promise<
  ApiResult<undefined, ApiErrorCode>
> {
  return requestContractResult<undefined>(
    API_ROUTES.chatButlerOutreachRead,
    { method: "POST" },
    undefined,
  );
}
