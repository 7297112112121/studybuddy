/**
 * 预定义域公共契约出口(barrel):域外只从此引用,不得直连域内文件。
 * 展示组件与 store 须经本出口供 admin 域接线(AXY-50)。
 */
export { PRESET_ERROR, type PresetErrorCode } from "./error";
export {
  presetAgentDefinitionSchema,
  presetAgentViewSchema,
  presetAgentViewsSchema,
  presetAgentCreatedViewSchema,
  presetAgentModelBindingUpdateSchema,
  type PresetAgentDefinitionInput,
  type PresetAgentView,
  type PresetAgentCreatedView,
  type PresetAgentModelBindingUpdateInput,
} from "./validation";
export {
  parsePresetRegistry,
  type ParsedPresetRegistry,
} from "./domain/preset-registry";
export {
  usePresetAgentsStore,
  type PresetAgentsState,
} from "./presentation/store";
export { default as PresetAgentSection } from "./presentation/components/PresetAgentSection";
export { listPresetAgents } from "./application/usecases/queries";
export {
  addPresetInstance,
  updatePresetAgentModelBinding,
  deletePresetRegistryByAgent,
} from "./application/usecases/service";
export {
  fetchPresetAgents,
  fetchPresetAddInstance,
  fetchAdminAgentModelBinding,
} from "./requests";
