/**
 * 文件作用:站点背景配置域校验单一真源:管理员更新请求契约与响应 wire
 * 契约;候选与界面风格值域分别引用全局配置件全集,禁止复写字面值。
 */
import { z } from "zod";

import { BACKGROUND_CANDIDATES } from "@/config/background";
import { SKINS } from "@/config/skin";

/** 响应 wire 契约:当前站点背景配置(面板回显与端点响应同源)。 */
export const siteBackgroundConfigViewSchema = z.object({
  candidate: z.enum(BACKGROUND_CANDIDATES),
  animationEnabled: z.boolean(),
  skin: z.enum(SKINS),
});

/** 请求契约:管理员更新站点背景配置(三项整体提交,即改即存)。 */
export const siteBackgroundConfigUpdateSchema = z.object({
  candidate: z.enum(BACKGROUND_CANDIDATES),
  animationEnabled: z.boolean(),
  skin: z.enum(SKINS),
});

export type SiteBackgroundConfigView = z.infer<
  typeof siteBackgroundConfigViewSchema
>;

export type SiteBackgroundConfigUpdateInput = z.infer<
  typeof siteBackgroundConfigUpdateSchema
>;
