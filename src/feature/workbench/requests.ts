/**
 * 工作台域统一接口端点词汇:布局读/写端点的 URL、方法与请求体组装单一来源,
 * 供 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { API_ROUTES } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import { requestContractResult } from "@/share/api/contract";
import {
  workbenchLayoutViewSchema,
  type WorkbenchLayoutInput,
  type WorkbenchLayoutView,
} from "@/feature/workbench/validation";

/** 读端点:按账号读工作台摆放,无记录由服务端返回默认三卡。 */
export function fetchWorkbenchLayout(): Promise<
  ApiResult<WorkbenchLayoutView, ApiErrorCode>
> {
  return requestContractResult<WorkbenchLayoutView>(
    API_ROUTES.workbenchLayout,
    undefined,
    workbenchLayoutViewSchema,
  );
}

/** 写端点:整表覆盖当前有序卡片类型列表。 */
export function saveWorkbenchLayout(
  input: WorkbenchLayoutInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.workbenchLayout, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}
