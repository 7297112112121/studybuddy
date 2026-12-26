/**
 * 模型配置客户端持有层:平台模型配置清单与编辑草稿(apiKey 只写不读);
 * 编排 action 调统一接口客户端端点词汇(model-config),竞态守卫与装载
 * 落定内化,保存成功后重载清单对齐服务端真源。
 */
import { create } from "zustand";

import {
  fetchAdminCreateModelConfig,
  fetchAdminDeleteModelConfig,
  fetchAdminModelConfigs,
  fetchAdminUpdateModelConfig,
} from "@/feature/model-config/requests";
import { AI_ERROR, type AiErrorCode } from "@/share/ai/error";
import type { ModelConfigView } from "@/feature/model-config/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  invalidModelConfigDraftKeys,
  type ModelConfigDraft,
} from "@/feature/model-config/domain/model-config-draft";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let modelConfigsLoadSeq = 0;

/** 本地未持久模型配置 id 前缀(判定与 agent 占位一致)。 */
const MODEL_LOCAL_ID_PREFIX = "model-local-";
let modelLocalSeq = 0;

type ModelConfigState = {
  /** 平台模型配置清单(agent 表单模型下拉与模型配置页共用)。 */
  modelConfigs: ModelConfigView[];
  /** 模型配置清单装载失败标记。 */
  modelConfigsLoadError: boolean;
  /** 模型配置页选中项 id(未持久占位含 model-local- 前缀)。 */
  selectedModelConfigId: string | null;
  /** 模型配置编辑草稿(apiKey 只写不读)。 */
  modelConfigDraft: ModelConfigDraft | null;
  /** 模型配置保存失败标记。 */
  modelConfigSaveError: boolean;
  /** 模型配置删除进行中标记。 */
  modelConfigDeleting: boolean;
  /** 模型配置删除失败标记(含被绑定阻止,分臂见 modelConfigDeleteBlocked)。 */
  modelConfigDeleteError: boolean;
  /** 删除被 agent 绑定阻止标记(业务裁决:阻止删除)。 */
  modelConfigDeleteBlocked: boolean;
  /** 模型配置校验失败字段键集合。 */
  modelConfigFieldErrors: string[];
  /** 装载平台模型配置清单;返回末次契约结果(过期响应返回 null)。 */
  loadModelConfigs: () => Promise<ApiResult<
    ModelConfigView[],
    ApiErrorCode
  > | null>;
  /** 选中模型配置并以全量值还原编辑草稿(apiKey 恒空)。 */
  selectModelConfig: (configId: string) => void;
  /** 创建模型配置占位项(apiKey 新建必填)。 */
  createModelConfig: (placeholderName: string) => void;
  /** 模型配置草稿整对象写回。 */
  setModelConfigDraft: (draft: ModelConfigDraft) => void;
  /** 保存模型配置草稿:未持久项走创建(密钥必填),其余走更新(apiKey
      留空 = 保留旧值);成功后重载清单。 */
  saveModelConfigDraft: () => Promise<ApiResult<
    ModelConfigView,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 删除当前选中模型配置:未持久占位纯本地移除;被绑定阻止置
      modelConfigDeleteBlocked,其余失败置 modelConfigDeleteError。 */
  deleteModelConfig: () => Promise<ApiResult<
    undefined,
    ApiErrorCode | AiErrorCode
  > | null>;
  /** 放弃模型配置草稿(还原选中项全量原值)。 */
  discardModelConfigDraft: () => void;
};

export const useModelConfigStore = create<ModelConfigState>()((set, get) => ({
  modelConfigs: [],
  modelConfigsLoadError: false,
  selectedModelConfigId: null,
  modelConfigDraft: null,
  modelConfigSaveError: false,
  modelConfigDeleting: false,
  modelConfigDeleteError: false,
  modelConfigDeleteBlocked: false,
  modelConfigFieldErrors: [],

  loadModelConfigs: async () => {
    const seq = ++modelConfigsLoadSeq;
    const result = await fetchAdminModelConfigs();
    if (seq !== modelConfigsLoadSeq) return null;
    if (!result.ok) {
      set({ modelConfigsLoadError: true });
      return result;
    }
    set({ modelConfigs: result.data, modelConfigsLoadError: false });
    return result;
  },

  selectModelConfig: (configId) => {
    const config = get().modelConfigs.find((item) => item.id === configId);
    if (!config) return;
    set({
      selectedModelConfigId: configId,
      modelConfigDraft: {
        id: config.id,
        name: config.name,
        providerType: config.providerType,
        model: config.model,
        apiKey: "",
        baseUrl: config.baseUrl ?? "",
        contextLimit:
          config.contextLimit === null ? "" : String(config.contextLimit),
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },

  createModelConfig: (placeholderName) => {
    const id = `${MODEL_LOCAL_ID_PREFIX}${++modelLocalSeq}`;
    set({
      selectedModelConfigId: id,
      modelConfigDraft: {
        id,
        name: placeholderName,
        providerType: "",
        model: "",
        apiKey: "",
        baseUrl: "",
        contextLimit: "",
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },

  setModelConfigDraft: (draft) =>
    set({ modelConfigDraft: draft, modelConfigFieldErrors: [] }),

  saveModelConfigDraft: async () => {
    const { selectedModelConfigId, modelConfigDraft, modelConfigs } = get();
    const selected = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    const isPlaceholder =
      selectedModelConfigId !== null &&
      (selected === undefined ||
        selectedModelConfigId.startsWith(MODEL_LOCAL_ID_PREFIX));
    if (selectedModelConfigId === null || modelConfigDraft === null) {
      return null;
    }
    // 客户端提交门:必填字段逐项拦截,不发请求(apiKey 仅新建必填)
    const invalidKeys = invalidModelConfigDraftKeys(
      modelConfigDraft,
      isPlaceholder,
    );
    if (invalidKeys.length > 0) {
      set({ modelConfigFieldErrors: invalidKeys });
      return null;
    }
    const input = {
      name: modelConfigDraft.name,
      providerType: modelConfigDraft.providerType,
      model: modelConfigDraft.model,
      apiKey: modelConfigDraft.apiKey,
      baseUrl:
        modelConfigDraft.baseUrl === "" ? undefined : modelConfigDraft.baseUrl,
      // 空串 = 清空(null);非空折数字,非法文本折 null 由契约拦截
      contextLimit:
        modelConfigDraft.contextLimit === ""
          ? null
          : Number(modelConfigDraft.contextLimit),
    };
    if (isPlaceholder) {
      const result = await fetchAdminCreateModelConfig(input);
      if (!result.ok) {
        set({ modelConfigSaveError: true });
        return result;
      }
      // 选中切持久 id 并以回执视图还原草稿(apiKey 恒空),重载清单对齐
      const view = result.data;
      set({
        selectedModelConfigId: view.id,
        modelConfigDraft: {
          id: view.id,
          name: view.name,
          providerType: view.providerType,
          model: view.model,
          apiKey: "",
          baseUrl: view.baseUrl ?? "",
          contextLimit:
            view.contextLimit === null ? "" : String(view.contextLimit),
        },
        modelConfigSaveError: false,
      });
      void get().loadModelConfigs();
      return result;
    }
    const result = await fetchAdminUpdateModelConfig(
      selectedModelConfigId,
      input,
    );
    if (!result.ok) {
      set({ modelConfigSaveError: true });
      return result;
    }
    set({ modelConfigSaveError: false });
    void get().loadModelConfigs();
    return result;
  },

  deleteModelConfig: async () => {
    const { selectedModelConfigId, modelConfigs } = get();
    const selected = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    if (!selected) return null;
    const clearSelected = {
      selectedModelConfigId: null,
      modelConfigDraft: null,
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (selectedModelConfigId?.startsWith(MODEL_LOCAL_ID_PREFIX)) {
      set({ ...clearSelected, modelConfigDeleting: false });
      return { ok: true };
    }
    set({
      modelConfigDeleting: true,
      modelConfigDeleteError: false,
      modelConfigDeleteBlocked: false,
    });
    const result = await fetchAdminDeleteModelConfig(selectedModelConfigId!);
    if (!result.ok) {
      set({
        modelConfigDeleting: false,
        modelConfigDeleteError: true,
        modelConfigDeleteBlocked: result.error === AI_ERROR.MODEL_CONFIG_IN_USE,
      });
      return result;
    }
    set((state) => ({
      modelConfigs: state.modelConfigs.filter(
        (item) => item.id !== selectedModelConfigId,
      ),
      ...clearSelected,
      modelConfigDeleting: false,
    }));
    return result;
  },

  discardModelConfigDraft: () => {
    const { selectedModelConfigId, modelConfigs } = get();
    if (selectedModelConfigId === null) return;
    const config = modelConfigs.find(
      (item) => item.id === selectedModelConfigId,
    );
    if (!config) return;
    set({
      modelConfigDraft: {
        id: config.id,
        name: config.name,
        providerType: config.providerType,
        model: config.model,
        apiKey: "",
        baseUrl: config.baseUrl ?? "",
        contextLimit:
          config.contextLimit === null ? "" : String(config.contextLimit),
      },
      modelConfigSaveError: false,
      modelConfigFieldErrors: [],
    });
  },
}));
