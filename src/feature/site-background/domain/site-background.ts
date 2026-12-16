/**
 * 文件作用:站点背景配置域内纯计算:数据库行到视图的投影与无记录出厂
 * 回退(星点候选 + 动画关),全站呈现与管理员面板共用同一回退语义。
 */
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

/** 站点背景配置行形状(与 infrastructure 表定义字段对齐的窄投影)。 */
type SiteBackgroundConfigRow = {
  candidate: string;
  animationEnabled: boolean;
};

/** 作用:行投影为站点背景配置视图;无记录时按出厂回退取值。 */
export function resolveSiteBackgroundConfig(
  _row: SiteBackgroundConfigRow | null,
): SiteBackgroundConfigView {
  // TODO: 无记录回退出厂值(星点候选 + 动画关),有记录投影候选与开关
  throw new Error("TODO: 实现站点背景配置投影与回退");
}
