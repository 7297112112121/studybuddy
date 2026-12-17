/**
 * 文件作用:站点背景配置域读路径的数据库查询(呈现层与端点共用);入参
 * 校验统一在契约切面完成,产出形状对齐响应契约(siteBackgroundConfigViewSchema)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { siteBackgroundConfig } from "@/db/schema";
import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 作用:读站点背景配置(全站单例);无记录经域纯函数走出厂回退。 */
export async function getSiteBackgroundConfig(): Promise<SiteBackgroundConfigView> {
  const [row] = await db
    .select()
    .from(siteBackgroundConfig)
    .where(eq(siteBackgroundConfig.id, 1))
    .limit(1);
  return resolveSiteBackgroundConfig(row ?? null);
}
