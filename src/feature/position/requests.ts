/**
 * 职位域统一接口端点词汇:职位清单维护端点的 URL、方法与请求组装单一
 * 来源;载荷经响应契约 schema 复验。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiAdminPosition } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  positionViewSchema,
  positionViewsSchema,
  type AdminPositionCreateInput,
  type AdminPositionUpdateInput,
  type PositionView,
} from "@/feature/position/validation";

/** 读端点:列职位清单(创建底稿,无发布语义)。 */
export function fetchAdminPositions(): Promise<
  ApiResult<PositionView[], ApiErrorCode>
> {
  return requestContractResult<PositionView[]>(
    API_ROUTES.adminPositions,
    undefined,
    positionViewsSchema,
  );
}

/** 写端点:创建职位(名称唯一,重复归一 INVALID_INPUT),回执为职位视图。 */
export function fetchAdminCreatePosition(
  input: AdminPositionCreateInput,
): Promise<ApiResult<PositionView, ApiErrorCode>> {
  return requestContractResult<PositionView>(
    API_ROUTES.adminPositions,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    positionViewSchema,
  );
}

/** 写端点:更新职位(缺省合并,改名唯一排除自身),载荷为更新后视图。 */
export function fetchAdminUpdatePosition(
  positionId: string,
  input: AdminPositionUpdateInput,
): Promise<ApiResult<PositionView, ApiErrorCode>> {
  return requestContractResult<PositionView>(
    apiAdminPosition(positionId),
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    positionViewSchema,
  );
}

/** 写端点:删除职位(硬删,删除即移出清单,不追溯已创建用户级角色),
 *  成功无载荷。 */
export function fetchAdminDeletePosition(
  positionId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminPosition(positionId), {
    method: "DELETE",
  });
}
