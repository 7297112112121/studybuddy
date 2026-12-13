/**
 * 课堂草稿域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供域 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  classroomDraftViewNullableSchema,
  type ClassroomDraftInput,
  type ClassroomDraftView,
} from "@/feature/classroom/validation";

/** 读端点:取当前会话的单一草稿;从未保存过时载荷为 null(空态)。 */
export function fetchClassroomDraft(): Promise<
  ApiResult<ClassroomDraftView | null, ApiErrorCode>
> {
  return requestContractResult<ClassroomDraftView | null>(
    API_ROUTES.classroomDraft,
    undefined,
    classroomDraftViewNullableSchema,
  );
}

/** 写端点:整体覆盖保存(内容+语言),成功无载荷。 */
export function putClassroomDraft(
  input: ClassroomDraftInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.classroomDraft, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}
