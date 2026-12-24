/** store 组合状态类型:slices 按职责合并(对齐 apps/web 状态库切片惯例)。 */
import type { EntriesSlice } from "./entries-slice";

export type MergeState = EntriesSlice;
