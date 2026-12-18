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

/** 预定义定义条目解析:逐条过校验真源,失配剔除归集(实现归编码期)。 */
export function parsePresetRegistry(): ParsedPresetRegistry {
  // TODO(AXY-50 编码期):逐条 presetAgentDefinitionSchema.safeParse,
  // 失配条目归集 invalid(尽量识别 presetId)后剔除,可用项保序返回。
  throw new Error("NOT_IMPLEMENTED");
}
