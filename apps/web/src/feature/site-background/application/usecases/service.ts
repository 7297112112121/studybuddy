/**
 * 文件作用:站点背景配置域写路径服务:全站单例配置的整体更新(即改即存,
 * 并发写以最后写入生效),合法入参由契约切面复验后直接落库。
 */
import { db } from "@/config/db";
import { siteBackgroundConfig } from "@/db/schema";
import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";
import type { SiteBackgroundConfigUpdateInput } from "@/feature/site-background/validation";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 作用:更新站点背景配置(单例行 upsert,回更新后视图)。 */
export async function updateSiteBackgroundConfig(
  input: SiteBackgroundConfigUpdateInput,
): Promise<SiteBackgroundConfigView> {
  const [row] = await db
    .insert(siteBackgroundConfig)
    .values({
      id: 1,
      candidate: input.candidate,
      animationEnabled: input.animationEnabled,
      skin: input.skin,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteBackgroundConfig.id,
      set: {
        candidate: input.candidate,
        animationEnabled: input.animationEnabled,
        skin: input.skin,
        updatedAt: new Date(),
      },
    })
    .returning();
  return resolveSiteBackgroundConfig(row ?? null);
}
