/**
 * 课堂草稿业务数据客户端持有层:纯状态与读/写编排;编排 action 调统一
 * 接口客户端端点词汇(classroom/requests)发起请求,失败归一与保存语义
 * 内化本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 * 保存语义(BR-03):静默自动(防抖+切语言即存)+手动即时;失败保脏静默,
 * 超限映射 limit;in-flight 期间重复发起合并丢弃,完成后仍脏保留待下次
 * 触发;离开 flush 即保存直通(失败不丢内容)。
 * fetch reject 已由统一接口客户端契约切面(contract)归一进契约码,编排内
 * 无异常分支。
 */
import { create } from "zustand";

import { API_ERROR } from "@/config/error";
import {
  fetchClassroomDraft,
  putClassroomDraft,
} from "@/feature/classroom/requests";
import type { ClassroomLanguage } from "@/feature/classroom/validation";

/** 保存侧轻量错误标记语义:save=保存失败(可重试),limit=超 64KB 上限。 */
export type ClassroomSaveError = "save" | "limit" | null;

type ClassroomState = {
  /** 恢复完成标记:false 即尚未装载(页面呈现读取态/错误重试)。 */
  loaded: boolean;
  /** 恢复技术失败态:失败呈现与重试入口的依据(AC-1/E-1)。 */
  loadError: boolean;
  /** 空态标记:草稿记录不存在(引导呈现依据,与内容是否为空无关)。 */
  emptyDraft: boolean;
  /** 草稿内容:编辑器受控源;空态(hydrate null)落空串。 */
  content: string;
  /** 当前语言档位;空态默认 python(BR-06)。 */
  language: ClassroomLanguage;
  /** 脏标记:有未保存修改;保存成功清除,失败保留。 */
  dirty: boolean;
  /** in-flight 保存标记:保存期间禁用重复发起。 */
  saving: boolean;
  /** 保存侧轻量错误标记语义(非弹窗)。 */
  lastError: ClassroomSaveError;
  /** 恢复编排:读端点取草稿,有则载入,空态(null)落默认,失败 loaded 保持 false 可重试。 */
  hydrate: () => Promise<void>;
  /** 编辑编排:更新内容、置脏并清除旧错误标记;防抖排程由页面装配的控制器承载。 */
  setContent: (content: string) => void;
  /** 语言切换编排:置档并即时保存;失败回退原档且置脏。 */
  setLanguage: (language: ClassroomLanguage) => Promise<void>;
  /** 手动/防抖保存编排:in-flight 合并;成功清脏,失败保脏并落错误标记。 */
  saveNow: () => Promise<boolean>;
  /** 离开 flush 编排:应用内离开前调用,返回是否保存成功(失败不跳转)。 */
  flushOnLeave: () => Promise<boolean>;
};

/** in-flight 期间有保存请求到达(合并丢弃)标记:完成时据此保留脏标记,
    由下次防抖/手动/flush 触发补存。 */
let saveRequestedDuringFlight = false;

export const useClassroomStore = create<ClassroomState>()((set, get) => ({
  loaded: false,
  loadError: false,
  emptyDraft: false,
  content: "",
  language: "python",
  dirty: false,
  saving: false,
  lastError: null,

  async hydrate() {
    const result = await fetchClassroomDraft();
    if (!result.ok) {
      set({ loaded: false, loadError: true });
      return;
    }
    if (result.data === null) {
      set({
        loaded: true,
        loadError: false,
        emptyDraft: true,
        content: "",
        language: "python",
        dirty: false,
      });
      return;
    }
    set({
      loaded: true,
      loadError: false,
      emptyDraft: false,
      content: result.data.content ?? "",
      language: result.data.language,
      dirty: false,
    });
  },

  setContent(content) {
    set({ content, dirty: true, lastError: null });
  },

  async setLanguage(language) {
    const previous = get().language;
    set({ language, lastError: null });
    const ok = await get().saveNow();
    if (!ok) {
      set({ language: previous, lastError: "save", dirty: true });
    }
  },

  async saveNow() {
    if (get().saving) {
      saveRequestedDuringFlight = true;
      return false;
    }
    const snapshot = { content: get().content, language: get().language };
    saveRequestedDuringFlight = false;
    set({ saving: true });
    const result = await putClassroomDraft(snapshot);
    set({ saving: false });
    if (!result.ok) {
      const limit =
        result.error === API_ERROR.INVALID_INPUT &&
        "fieldErrors" in result &&
        "content" in result.fieldErrors;
      set({ lastError: limit ? "limit" : "save" });
      return false;
    }
    const current = get();
    if (
      !saveRequestedDuringFlight &&
      current.content === snapshot.content &&
      current.language === snapshot.language
    ) {
      set({ dirty: false, lastError: null, emptyDraft: false });
    }
    return true;
  },

  async flushOnLeave() {
    if (!get().dirty) {
      return true;
    }
    return get().saveNow();
  },
}));
