/**
 * 全站背景候选配置(全局配置件,与 routes/logger 同级的全局配置)。
 *
 * 背景体系契约:候选标识业务键 + 默认候选构建期常量。
 * AXY-49 接入点:届时「默认背景一项」由管理员配置承载运行时取值,
 * 候选业务键与本文件类型保持不变(AXY-48 proposal 7.4 代码契约)。
 */

/** 背景候选业务键:星点 / 极光 / 水墨留白(AXY-48 proposal 5.1 背景候选实体标识)。 */
export type BackgroundCandidate = "stars" | "aurora" | "white-art";

/** 背景候选业务键全集:值域封闭,呈现与管理员配置同源引用,禁止复写字面值。 */
export const BACKGROUND_CANDIDATES = ["stars", "aurora", "white-art"] as const;

/** 全站默认背景候选:构建期常量(AXY-48 裁决 5,治理后沿用星点)。 */
export const DEFAULT_BACKGROUND_CANDIDATE: BackgroundCandidate = "stars";

/** 具备动画效果的候选值域:动画开关仅对此类候选有意义(极光候选装饰层
 *  无动画节点,开关对其无效果,呈现侧据此禁用与标注)。 */
export const ANIMATED_BACKGROUND_CANDIDATES = ["stars"] as const;
