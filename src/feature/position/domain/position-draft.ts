/**
 * 职位编辑草稿纯函数:客户端提交门必填与长度上限拦截;无 React 依赖。
 */
import {
  POSITION_NAME_MAX,
  POSITION_PROMPT_MAX,
} from "@/feature/position/validation";

/** 职位编辑草稿(名称与基础提示词两字段,整表单受控)。 */
export type PositionDraft = {
  id: string;
  name: string;
  basePrompt: string;
};

/** 职位草稿客户端提交门:必填与长度上限逐项拦截,返回字段键数组。 */
export function invalidPositionDraftKeys(draft: PositionDraft): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "" || draft.name.length > POSITION_NAME_MAX) {
    keys.push("name");
  }
  if (
    draft.basePrompt.trim() === "" ||
    draft.basePrompt.length > POSITION_PROMPT_MAX
  ) {
    keys.push("basePrompt");
  }
  return keys;
}
