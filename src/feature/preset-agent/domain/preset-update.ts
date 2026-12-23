/**
 * 预定义域更新判定纯计算(AXY-66):定义显式提供字段与已添加实例当前配置
 * 的一致性判定(BR-01/C-01)。省略字段不参与比对;无 IO、无 React 依赖。
 */
import type { AdminAgentView } from "@/feature/admin/validation";

import type { PresetAgentDefinitionInput } from "../validation";

/** 实例当前配置比对面:框架 agent 清单读出的字段子集。 */
export type PresetInstanceConfig = Pick<
  AdminAgentView,
  "name" | "systemPrompt" | "chatConfig"
>;

/** 结构化值深比:对象按可枚举键集合比较,数组逐项比较,与键序无关。 */
function isDeepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true;
  }
  if (
    typeof left !== "object" ||
    typeof right !== "object" ||
    left === null ||
    right === null
  ) {
    return false;
  }
  if (Array.isArray(left) !== Array.isArray(right)) {
    return false;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => isDeepEqual(item, right[index]))
    );
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every(
    (key) =>
      Object.hasOwn(rightRecord, key) &&
      isDeepEqual(leftRecord[key], rightRecord[key]),
  );
}

/**
 * 判定定义显式提供字段与实例当前配置是否一致:name 必比;systemPrompt 与
 * chatConfig 仅在定义提供时参与(chatConfig 深比)。
 */
export function isPresetDefinitionInSync(
  definition: PresetAgentDefinitionInput,
  instance: PresetInstanceConfig,
): boolean {
  if (definition.name !== instance.name) {
    return false;
  }
  if (
    definition.systemPrompt !== undefined &&
    definition.systemPrompt !== instance.systemPrompt
  ) {
    return false;
  }
  if (
    definition.chatConfig !== undefined &&
    !isDeepEqual(definition.chatConfig, instance.chatConfig)
  ) {
    return false;
  }
  return true;
}
