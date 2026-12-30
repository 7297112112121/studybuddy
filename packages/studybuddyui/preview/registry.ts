/**
 * 词条注册表：按术语表序号排列、分四族；HINTS 镜像 .agents/rules/术语表.md
 * 第 4 列（真源在术语表，按序号取句）。沉库新组件：demos/ 对应族加词条 +
 * HINTS 加一行（与术语表、桶导出、锁定测试同批）。
 */
import type { ReactNode } from "react";

import { BACKGROUNDS_FAMILY } from "./demos/backgrounds-family";
import { FORM_FAMILY } from "./demos/form-family";
import { OVERLAY_FAMILY } from "./demos/overlay-family";
import { UI_FAMILY } from "./demos/ui-family";

/** 词条：序号、专业中文名称（对齐术语表）、演示 JSX。 */
export type Demo = { no: number; name: string; node: ReactNode };

/** 功能族：术语表代码位置的目录族。 */
export type Family = { key: string; title: string; demos: Demo[] };

/** 何时使用短句：镜像 .agents/rules/术语表.md 第 4 列（真源在术语表，按序号取句）。 */
export const HINTS: Record<number, string> = {
  1: "触发即时动作",
  2: "一组相关内容的视觉分区",
  3: "选项多于 3 个的单选",
  4: "页面内常驻静态反馈",
  5: "破坏性/不可逆操作前的强制确认",
  6: "不离开当前页承载临时内容/表单",
  7: "内容默认收起、按需展开",
  8: "单行短文本输入",
  9: "表单字段名标注，禁单独使用",
  10: "二值状态即时切换",
  11: "多视图并列切换",
  12: "多行/长文本输入",
  13: "悬停轻量说明，移开即消失",
  14: "渲染 GFM 文本内容",
  15: "全站背景候选：暗色氛围",
  16: "全站背景默认候选：唯一带动画开关",
  17: "全站背景候选：浅色留白",
};

/** 功能族注册表：侧栏菜单与主区渲染的唯一数据源。 */
export const FAMILIES: Family[] = [UI_FAMILY, FORM_FAMILY, OVERLAY_FAMILY, BACKGROUNDS_FAMILY];
