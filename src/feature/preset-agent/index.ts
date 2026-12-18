/**
 * 预定义域公共契约出口(barrel):域外只从此引用,不得直连域内文件。
 * 展示组件与 store 须经本出口供 admin 域接线(AXY-50);仅客户端安全面
 * (server 侧 queries/service 由端点路由直连域内路径,不入 barrel——
 * 否则客户端组件经 barrel 引入即把 db/postgres 拉进浏览器包)。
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
  usePresetAgentsStore,
  type PresetAgentsState,
} from "./presentation/store";
export { default as PresetAgentSection } from "./presentation/components/PresetAgentSection";
export {
  fetchPresetAgents,
  fetchPresetAddInstance,
  fetchAdminAgentModelBinding,
} from "./requests";
