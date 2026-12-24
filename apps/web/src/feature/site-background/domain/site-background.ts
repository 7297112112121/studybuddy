/**
 * 文件作用:站点背景配置域内纯计算:数据库行到视图的投影与无记录出厂
 * 回退(星点候选 + 动画关 + 毛玻璃风格),全站呈现与管理员面板共用同一
 * 回退语义。
 */
import { DEFAULT_BACKGROUND_CANDIDATE } from "@/config/background";
import { DEFAULT_SKIN } from "@/config/skin";

import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 站点背景配置行形状(与 infrastructure 表定义字段对齐的窄投影)。 */
type SiteBackgroundConfigRow = {
  candidate: string;
  animationEnabled: boolean;
  skin: string;
};

/** 作用:行投影为站点背景配置视图;无记录时按出厂回退取值。 */
export function resolveSiteBackgroundConfig(
  row: SiteBackgroundConfigRow | null,
): SiteBackgroundConfigView {
  if (row === null) {
    return {
      candidate: DEFAULT_BACKGROUND_CANDIDATE,
      animationEnabled: false,
      skin: DEFAULT_SKIN,
    };
  }
  return {
    candidate: row.candidate as SiteBackgroundConfigView["candidate"],
    animationEnabled: row.animationEnabled,
    skin: row.skin as SiteBackgroundConfigView["skin"],
  };
}
