/**
 * 文件作用:站点背景配置域读路径的数据库查询(呈现层与端点共用);入参
 * 校验统一在契约切面完成,产出形状对齐响应契约(siteBackgroundConfigViewSchema)。
 */
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 作用:读站点背景配置(全站单例);无记录经域纯函数走出厂回退。 */
export async function getSiteBackgroundConfig(): Promise<SiteBackgroundConfigView> {
  // TODO: 读单例行(主键恒为 1)并经 resolveSiteBackgroundConfig 投影,
  // 无记录传 null 走出厂回退
  throw new Error("TODO: 实现站点背景配置读取");
}
