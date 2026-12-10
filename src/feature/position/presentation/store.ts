/**
 * 职位客户端持有层:职位清单与编辑草稿;编排 action 调统一接口客户端
 * 端点词汇(position),竞态守卫与装载落定内化,保存成功后重载清单对齐
 * 服务端真源(名称唯一裁决在服务端)。
 */
import { create } from "zustand";

import {
  fetchAdminCreatePosition,
  fetchAdminDeletePosition,
  fetchAdminPositions,
  fetchAdminUpdatePosition,
} from "@/feature/position/requests";
import type { PositionView } from "@/feature/position/validation";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  invalidPositionDraftKeys,
  type PositionDraft,
} from "@/feature/position/domain/position-draft";

/** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
let positionsLoadSeq = 0;

/** 本地未持久职位 id 前缀(判定与 agent 占位一致)。 */
const POSITION_LOCAL_ID_PREFIX = "pos-local-";
let positionLocalSeq = 0;

type PositionState = {
  /** 职位清单。 */
  positions: PositionView[];
  /** 职位清单装载失败标记。 */
  positionsLoadError: boolean;
  /** 职位页选中项 id(未持久占位含 pos-local- 前缀)。 */
  selectedPositionId: string | null;
  /** 职位表单草稿。 */
  positionDraft: PositionDraft | null;
  /** 职位保存校验失败字段键集合。 */
  positionFieldErrors: string[];
  /** 职位保存失败标记。 */
  positionSaveError: boolean;
  /** 职位删除进行中标记。 */
  positionDeleting: boolean;
  /** 职位删除失败标记。 */
  positionDeleteError: boolean;
  /** 装载职位清单;返回末次契约结果。 */
  loadPositions: () => Promise<ApiResult<PositionView[], ApiErrorCode> | null>;
  /** 选中职位并以全量值还原表单草稿。 */
  selectPosition: (positionId: string) => void;
  /** 创建职位占位项(未持久,保存走创建分支)。 */
  createPosition: (placeholderName: string) => void;
  /** 职位草稿整对象写回。 */
  setPositionDraft: (draft: PositionDraft) => void;
  /** 保存职位草稿:未持久占位走创建,其余走更新(缺省合并);客户端提交
      门不过不发请求,成功后重载清单。 */
  savePositionDraft: () => Promise<ApiResult<
    PositionView,
    ApiErrorCode
  > | null>;
  /** 放弃职位草稿(还原选中项全量原值)。 */
  discardPositionDraft: () => void;
  /** 删除当前选中职位:未持久占位纯本地移除,持久项调删除端点(硬删,
      不追溯已创建用户级角色);失败置 positionDeleteError 且清单保留。 */
  deletePosition: () => Promise<ApiResult<undefined, ApiErrorCode> | null>;
};

export const usePositionStore = create<PositionState>()((set, get) => ({
  positions: [],
  positionsLoadError: false,
  selectedPositionId: null,
  positionDraft: null,
  positionFieldErrors: [],
  positionSaveError: false,
  positionDeleting: false,
  positionDeleteError: false,

  loadPositions: async () => {
    const seq = ++positionsLoadSeq;
    const result = await fetchAdminPositions();
    if (seq !== positionsLoadSeq) return null;
    if (!result.ok) {
      set({ positionsLoadError: true });
      return result;
    }
    set({ positions: result.data, positionsLoadError: false });
    return result;
  },

  selectPosition: (positionId) => {
    const position = get().positions.find((item) => item.id === positionId);
    if (!position) return;
    set({
      selectedPositionId: positionId,
      positionDraft: {
        id: position.id,
        name: position.name,
        basePrompt: position.basePrompt,
      },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  createPosition: (placeholderName) => {
    const id = `${POSITION_LOCAL_ID_PREFIX}${++positionLocalSeq}`;
    set({
      positions: [
        {
          id,
          name: placeholderName,
          basePrompt: "",
          createdAt: "",
          updatedAt: "",
        },
        ...get().positions,
      ],
      selectedPositionId: id,
      positionDraft: { id, name: placeholderName, basePrompt: "" },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  setPositionDraft: (draft) =>
    set({ positionDraft: draft, positionFieldErrors: [] }),

  savePositionDraft: async () => {
    const { positions, selectedPositionId, positionDraft } = get();
    const selected = positions.find((item) => item.id === selectedPositionId);
    if (selectedPositionId === null || positionDraft === null || !selected) {
      return null;
    }
    // 客户端提交门:界限不过逐字段拦截,不发请求
    const invalidKeys = invalidPositionDraftKeys(positionDraft);
    if (invalidKeys.length > 0) {
      set({ positionFieldErrors: invalidKeys });
      return null;
    }
    const input = {
      name: positionDraft.name,
      basePrompt: positionDraft.basePrompt,
    };
    // 未持久占位走创建(重名归一 INVALID_INPUT 呈现),其余走更新
    const isPlaceholder =
      selectedPositionId.startsWith(POSITION_LOCAL_ID_PREFIX) ||
      selected.createdAt === "";
    const result = isPlaceholder
      ? await fetchAdminCreatePosition(input)
      : await fetchAdminUpdatePosition(selectedPositionId, input);
    if (!result.ok) {
      set({ positionSaveError: true });
      return result;
    }
    set({ positionSaveError: false });
    // 成功后重载清单对齐服务端真源(名称唯一裁决在服务端)
    void get().loadPositions();
    return result;
  },

  discardPositionDraft: () => {
    const { positions, selectedPositionId } = get();
    const position = positions.find((item) => item.id === selectedPositionId);
    if (!position) return;
    set({
      positionDraft: {
        id: position.id,
        name: position.name,
        basePrompt: position.basePrompt,
      },
      positionSaveError: false,
      positionFieldErrors: [],
    });
  },

  deletePosition: async () => {
    const { positions, selectedPositionId } = get();
    const selected = positions.find((item) => item.id === selectedPositionId);
    if (!selected) return null;
    const clearSelected = {
      selectedPositionId: null,
      positionDraft: null,
    };
    // 未持久占位项:无服务端资源,纯本地移除(判定与保存创建分支一致)
    if (
      selectedPositionId?.startsWith(POSITION_LOCAL_ID_PREFIX) ||
      selected.createdAt === ""
    ) {
      set((state) => ({
        positions: state.positions.filter(
          (item) => item.id !== selectedPositionId,
        ),
        ...clearSelected,
        positionDeleting: false,
        positionDeleteError: false,
      }));
      return { ok: true };
    }
    set({ positionDeleting: true, positionDeleteError: false });
    // 硬删即移出清单,不追溯已创建用户级角色;行未命中归一 NOT_FOUND
    const result = await fetchAdminDeletePosition(selectedPositionId!);
    if (!result.ok) {
      set({ positionDeleting: false, positionDeleteError: true });
      return result;
    }
    set((state) => ({
      positions: state.positions.filter(
        (item) => item.id !== selectedPositionId,
      ),
      ...clearSelected,
      positionDeleting: false,
    }));
    return result;
  },
}));
