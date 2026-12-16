/**
 * 文件作用:站点背景配置域统一接口客户端请求层:端点词汇、方法与请求
 * 组装单一来源;载荷经响应契约 schema 复验。
 */
import { requestContractResult } from "@/share/api/contract";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import { API_ROUTES } from "@/config/routes";
import {
  siteBackgroundConfigViewSchema,
  type SiteBackgroundConfigUpdateInput,
  type SiteBackgroundConfigView,
} from "@/feature/site-background/validation";

/** 读端点:读站点背景配置(管理面板回显用)。 */
export function fetchSiteBackgroundConfig(): Promise<
  ApiResult<SiteBackgroundConfigView, ApiErrorCode>
> {
  return requestContractResult<SiteBackgroundConfigView>(
    API_ROUTES.adminBackgroundConfig,
    undefined,
    siteBackgroundConfigViewSchema,
  );
}

/** 写端点:更新站点背景配置(即改即存,两项整体提交)。 */
export function fetchUpdateSiteBackgroundConfig(
  input: SiteBackgroundConfigUpdateInput,
): Promise<ApiResult<SiteBackgroundConfigView, ApiErrorCode>> {
  return requestContractResult<SiteBackgroundConfigView>(
    API_ROUTES.adminBackgroundConfig,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    siteBackgroundConfigViewSchema,
  );
}
