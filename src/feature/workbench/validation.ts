/**
 * 工作台域校验单一真源:卡片类型枚举、默认摆放与布局读写 wire 契约。
 */
import { z } from "zod";

/** 卡片类型取值域(与 `workbench_card_type` 校验同源,含可添加的已注册类型)。 */
export const WORKBENCH_CARD_TYPES = [
  "today_schedule",
  "recent_classroom",
  "recommended_practice",
  "classroom_code",
] as const;

export type WorkbenchCardType = (typeof WORKBENCH_CARD_TYPES)[number];

/** 默认摆放:今日安排→最近课堂→推荐练习(AC-1/BR-01;不含仅添加入口的课堂代码卡片)。 */
export const DEFAULT_WORKBENCH_CARDS: readonly WorkbenchCardType[] = [
  "today_schedule",
  "recent_classroom",
  "recommended_practice",
];

/** 卡片类型 wire 枚举校验。 */
export const workbenchCardTypeSchema = z.enum(WORKBENCH_CARD_TYPES, {
  message: "workbench.error.invalidCard",
});

/** 工作台摆放读响应复验组合(有序卡片类型列表)。 */
export const workbenchLayoutViewSchema = z.object({
  cards: z.array(workbenchCardTypeSchema),
});

export type WorkbenchLayoutView = z.infer<typeof workbenchLayoutViewSchema>;

/** 工作台摆放写入参:白名单卡片类型,禁止重复(BR-02/BR-03)。 */
export const workbenchLayoutInputSchema = z.object({
  cards: z
    .array(workbenchCardTypeSchema)
    .refine((cards) => new Set(cards).size === cards.length, {
      message: "workbench.error.duplicateCard",
    }),
});

export type WorkbenchLayoutInput = z.infer<typeof workbenchLayoutInputSchema>;
