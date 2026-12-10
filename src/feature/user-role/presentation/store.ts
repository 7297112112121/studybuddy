/**
 * 用户级角色客户端持有层:角色清单与写编排;编排 action 调统一接口客户端
 * 端点词汇(user-role),竞态守卫内化,写成功即重取清单刷新,失败结果原样
 * 返回由调用侧呈现失败文案。
 */
import { create } from "zustand";

import {
  fetchChatUserRoles,
  fetchChatUserRoleDelete,
  fetchChatUserRoleUpdate,
  fetchChatUserRoleUpsert,
} from "@/feature/user-role/requests";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type {
  UserRoleUpdateInput,
  UserRoleUpsertInput,
  UserRoleView,
} from "@/feature/user-role/validation";

/** 角色清单竞态守卫:单调序号,过期响应整体丢弃。 */
let loadSeq = 0;

type UserRoleState = {
  /** 用户级角色清单(归属用户,后端过滤)。 */
  userRoles: UserRoleView[];
  /** 装载角色清单;返回末次契约结果(过期响应返回 null),失败分支由
      调用侧经失败分支策略分派。 */
  loadUserRoles: () => Promise<ApiResult<UserRoleView[], ApiErrorCode> | null>;
  /** 确认初稿:调创建端点(同职位再创建由后端转修改),成功后重取清单;
      返回末次契约结果,失败分支由调用侧分派。 */
  submitUserRoleDraft: (
    input: UserRoleUpsertInput,
  ) => Promise<ApiResult<UserRoleView, ApiErrorCode> | null>;
  /** 确认修改:调修改端点,成功后重取清单(下一轮即按新设定)。 */
  updateUserRole: (
    agentId: string,
    input: UserRoleUpdateInput,
  ) => Promise<ApiResult<UserRoleView, ApiErrorCode> | null>;
  /** 确认删除:调删除端点(框架级联删全部会话),成功后重取清单。 */
  deleteUserRole: (
    agentId: string,
  ) => Promise<ApiResult<undefined, ApiErrorCode> | null>;
};

export const useUserRoleStore = create<UserRoleState>()((set) => ({
  userRoles: [],

  loadUserRoles: async () => {
    const seq = ++loadSeq;
    const result = await fetchChatUserRoles();
    if (seq !== loadSeq) return null;
    if (result.ok) {
      set({ userRoles: result.data });
    }
    return result;
  },

  submitUserRoleDraft: async (input) => {
    const result = await fetchChatUserRoleUpsert(input);
    // 成功即重取清单刷新(同职位转修改后的列表以新名称呈现);失败原样
    // 返回不刷新,由调用侧呈现失败文案
    if (result.ok) {
      await useUserRoleStore.getState().loadUserRoles();
    }
    return result;
  },

  updateUserRole: async (agentId, input) => {
    const result = await fetchChatUserRoleUpdate(agentId, input);
    if (result.ok) {
      await useUserRoleStore.getState().loadUserRoles();
    }
    return result;
  },

  deleteUserRole: async (agentId) => {
    const result = await fetchChatUserRoleDelete(agentId);
    if (result.ok) {
      await useUserRoleStore.getState().loadUserRoles();
    }
    return result;
  },
}));
