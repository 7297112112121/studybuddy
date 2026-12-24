/**
 * 工具 store 切片接口:按职责拆分的状态/编排类型与合并类型;各 slice
 * 经 StateCreator<ToolState, [], [], XxxSlice> 组合进 index.ts。
 */
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";
import type { AiErrorCode } from "@/share/ai/error";

/** 工具清单/选中/表单草稿切片:清单装载、选中还原与草稿保存编排。 */
export interface ToolSlice {
  /** 平台工具清单(工具页数据源)。 */
  tools: AdminToolView[];
  /** 工具清单装载失败标记。 */
  toolsLoadError: boolean;
  /** 工具页选中项 id(未持久占位含 tool-local- 前缀)。 */
  selectedToolId: string | null;
  /** 工具表单草稿(连接配置可变区文本承载)。 */
  toolDraft: ToolDraft | null;
  /** 工具保存校验失败字段键集合。 */
  toolFieldErrors: string[];
  /** 工具保存失败标记。 */
  toolSaveError: boolean;
  /** 装载平台工具清单;返回末次契约结果(过期响应返回 null)。 */
  loadTools: () => Promise<ApiResult<
    AdminToolView[],
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 选中工具并以全量值还原表单草稿。 */
  selectTool: (toolId: string) => void;
  /** 新建 mcp 工具占位(未持久,保存走创建,默认禁用)。 */
  createTool: (placeholderName: string) => void;
  /** 工具草稿整对象写回。 */
  setToolDraft: (draft: ToolDraft) => void;
  /** 保存工具草稿:未持久占位走创建,其余走更新;提交门不过不发请求,
      成功后重载清单。 */
  saveToolDraft: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 放弃工具草稿(还原选中项全量原值)。 */
  discardToolDraft: () => void;
}

/** 工具级启停切片:启停直置与禁用确认弹窗编排。 */
export interface ToolToggleSlice {
  /** 工具启停请求在途:开关与弹窗确认钮禁用防双发。 */
  toolToggling: boolean;
  /** 禁用确认弹窗载荷(受影响 agent 名单):非 null 即弹窗开。 */
  kickAgents: { agentId: string; agentName: string }[] | null;
  /** 受影响名单反查在途标记。 */
  kickLoading: boolean;
  /** 禁用确认弹窗承载的待禁用工具 id(弹窗只承载单个工具,与选中态解耦)。 */
  pendingKickToolId: string | null;
  /** 工具启停:启用直置;禁用先经受影响名单反查(有绑定开确认弹窗,
      无绑定直接禁用)。 */
  toggleToolState: (
    tool: AdminToolView,
    enabled: boolean,
  ) => Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode> | null>;
  /** 确认踢出:携带确认提交禁用并收口弹窗。 */
  confirmKick: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 取消禁用确认弹窗。 */
  cancelKick: () => void;
}

/** 工具组级启停切片:组启停直置与组踢出确认弹窗编排。 */
export interface ToolGroupSlice {
  /** 组停用确认弹窗载荷(受影响 agent 名单):非 null 即弹窗开。 */
  groupKickAgents: { agentId: string; agentName: string }[] | null;
  /** 组受影响名单反查在途标记。 */
  groupKickLoading: boolean;
  /** 组停用确认弹窗承载的待停用组键。 */
  pendingKickGroupKey: string | null;
  /** 工具组级整体启停:启用直置;停用先经组受影响名单反查(有绑定开
   *  确认弹窗,无绑定直接停用)。 */
  toggleGroupState: (
    groupKey: string,
    enabled: boolean,
  ) => Promise<ApiResult<
    AdminToolGroupView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 组确认踢出:携带确认提交组停用并收口弹窗。 */
  confirmGroupKick: () => Promise<ApiResult<
    AdminToolGroupView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 取消组停用确认弹窗。 */
  cancelGroupKick: () => void;
}

/** 联网搜索密钥切片:密钥输入草稿与保存编排。 */
export interface ToolCredentialSlice {
  /** 联网搜索密钥输入草稿(只写不读,不回显旧密钥)。 */
  toolCredentialApiKey: string;
  /** 联网搜索密钥提交门失败字段键集合。 */
  toolCredentialFieldErrors: string[];
  /** 联网搜索密钥保存在途标记(保存钮禁用防双发)。 */
  toolCredentialSaving: boolean;
  /** 联网搜索密钥保存失败标记。 */
  toolCredentialSaveError: boolean;
  /** 写回联网搜索密钥输入草稿并清空错误态。 */
  setToolCredentialApiKey: (value: string) => void;
  /** 保存联网搜索密钥(AXY-58 骨架,实现归 plan_and_implement)。 */
  saveToolCredential: () => Promise<ApiResult<
    AdminToolView,
    ApiErrorCode | AiErrorCode
  > | null>;
}

/** 合并 store 类型:四切片交叉。 */
export type ToolState = ToolSlice &
  ToolToggleSlice &
  ToolGroupSlice &
  ToolCredentialSlice;
