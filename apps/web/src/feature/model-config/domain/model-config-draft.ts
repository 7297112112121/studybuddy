/**
 * 模型配置编辑草稿纯函数:客户端提交门必填拦截;无 React 依赖。
 */

/** 模型配置编辑草稿(apiKey 只写不读:编辑回显恒空,空串提交 = 保留旧值;
 *  contextLimit 表单态为字符串,空串提交 = 清空)。 */
export type ModelConfigDraft = {
  id: string;
  name: string;
  providerType: string;
  model: string;
  apiKey: string;
  baseUrl: string;
  contextLimit: string;
};

/** 模型配置草稿客户端提交门:必填字段逐项拦截,返回字段键数组;
 *  apiKey 仅新建必填(编辑留空语义 = 保留旧值)。 */
export function invalidModelConfigDraftKeys(
  draft: ModelConfigDraft,
  isNew: boolean,
): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "") {
    keys.push("name");
  }
  if (draft.providerType === "") {
    keys.push("providerType");
  }
  if (draft.model.trim() === "") {
    keys.push("model");
  }
  if (isNew && draft.apiKey.trim() === "") {
    keys.push("apiKey");
  }
  return keys;
}
