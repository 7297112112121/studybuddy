/**
 * 文件作用:站点背景配置域校验单一真源:管理员更新请求契约与响应 wire
 * 契约;候选值域引用全局配置件全集,禁止复写字面值。
 */
import { z } from "zod";

import { BACKGROUND_CANDIDATES } from "@/config/background";

/** 响应 wire 契约:当前站点背景配置(面板回显与端点响应同源)。 */
export const siteBackgroundConfigViewSchema = z.object({
  candidate: z.enum(BACKGROUND_CANDIDATES),
  animationEnabled: z.boolean(),
});

/** 请求契约:管理员更新站点背景配置(两项整体提交,即改即存)。 */
export const siteBackgroundConfigUpdateSchema = z.object({
  candidate: z.enum(BACKGROUND_CANDIDATES),
  animationEnabled: z.boolean(),
});

export type SiteBackgroundConfigView = z.infer<
  typeof siteBackgroundConfigViewSchema
>;

export type SiteBackgroundConfigUpdateInput = z.infer<
  typeof siteBackgroundConfigUpdateSchema
>;
