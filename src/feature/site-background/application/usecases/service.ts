/**
 * 文件作用:站点背景配置域写路径服务:全站单例配置的整体更新(即改即存,
 * 并发写以最后写入生效),合法入参由契约切面复验后直接落库。
 */
import type { SiteBackgroundConfigUpdateInput } from "@/feature/site-background/validation";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 作用:更新站点背景配置(单例行 upsert,回更新后视图)。 */
export async function updateSiteBackgroundConfig(
  _input: SiteBackgroundConfigUpdateInput,
): Promise<SiteBackgroundConfigView> {
  // TODO: 单例行 upsert(主键恒为 1)并回投影视图
  throw new Error("TODO: 实现站点背景配置更新");
}
