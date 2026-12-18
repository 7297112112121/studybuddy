/**
 * 预定义域内纯计算:定义文件(随部署自带)的唯一消费面。结构校验
 * 交 validation 单一真源;本模块只做条目级的校验拆分与剔除归集
 * (BR-06:失配条目剔除不阻断,失败原因交调用方留痕)。
 */
import { PRESET_AGENTS } from "@/config/preset-agents";

import {
  presetAgentDefinitionSchema,
  type PresetAgentDefinitionInput,
} from "../validation";

/** 失配条目归集条目:供留痕与空态判定(全部失配即空清单)。 */
export type InvalidPresetEntry = {
  /** 可识别时的 presetId(结构失配无法识别时为 null)。 */
  presetId: string | null;
  /** 失配原因摘要(留痕用,不透出界面)。 */
  reason: string;
};

/** 校验拆分回执:可用清单 + 失配归集(顺序保持文件定义顺序)。 */
export type ParsedPresetRegistry = {
  presets: PresetAgentDefinitionInput[];
  invalid: InvalidPresetEntry[];
};

/** 预定义定义条目解析:逐条过校验真源,失配剔除归集(BR-06)。 */
export function parsePresetRegistry(): ParsedPresetRegistry {
  const presets: PresetAgentDefinitionInput[] = [];
  const invalid: InvalidPresetEntry[] = [];
  for (const entry of PRESET_AGENTS) {
    const parsed = presetAgentDefinitionSchema.safeParse(entry);
    if (parsed.success) {
      presets.push(parsed.data);
      continue;
    }
    const presetId =
      typeof entry === "object" &&
      entry !== null &&
      typeof (entry as { presetId?: unknown }).presetId === "string"
        ? (entry as { presetId: string }).presetId
        : null;
    const issue = parsed.error.issues[0];
    invalid.push({
      presetId,
      reason: `${issue?.path.join(".") ?? "<entry>"}: ${issue?.message ?? "invalid"}`,
    });
  }
  return { presets, invalid };
}
