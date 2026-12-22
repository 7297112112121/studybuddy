/**
 * 全站界面风格配置(全局配置件,与 background 同级):界面风格业务键 +
 * 默认风格构建期常量(proposal AXY-61 5.1 / D-04)。
 */

/** 界面风格业务键:毛玻璃(现有深空玻璃质感)/ 极简白(浅色极简)。 */
export type Skin = "glass" | "minimal-white";

/** 界面风格业务键全集:值域封闭,呈现、校验与管理员面板同源引用。 */
export const SKINS = ["glass", "minimal-white"] as const;

/** 全站默认界面风格:毛玻璃(proposal AXY-61 D-04)。 */
export const DEFAULT_SKIN: Skin = "glass";
