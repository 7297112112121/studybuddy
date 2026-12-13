/**
 * 课堂代码业务数据客户端持有层:纯状态与读/写编排;编排 action 调统一
 * 接口客户端端点词汇(classroom/requests)发起请求,失败归一与保存语义
 * 内化本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 * 编排实现归实现期:骨架期 action 为占位壳,签名与状态形态已定型。
 * fetch reject 已由统一接口客户端契约切面(contract)归一进契约码,编排内
 * 无异常分支。
 */
import { create } from "zustand";

import type {
  ClassroomCodeListItem,
  ClassroomLanguage,
} from "@/feature/classroom/validation";

/** 保存侧轻量错误标记语义:save=保存失败(可重试),limit=超 64KB 上限。 */
export type ClassroomSaveError = "save" | "limit" | null;

/** 新建编排 outcome:字段错误 inline 呈现,技术失败标记可重试。 */
export type CreateCodeOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; retryable?: boolean };

type ClassroomState = {
  /** 恢复完成标记:false 即尚未装载(页面呈现读取态/错误重试)。 */
  loaded: boolean;
  /** 恢复技术失败态:失败呈现与重试入口的依据。 */
  loadError: boolean;
  /** 名下全部课堂代码(创建序,仅元数据)。 */
  codes: ClassroomCodeListItem[];
  /** 当前选中份 id;空态(名下无代码)为 null。 */
  selectedId: string | null;
  /** 选中份内容:编辑器受控源;空态落空串。 */
  content: string;
  /** 选中份语言档位;空态默认 python。 */
  language: ClassroomLanguage;
  /** 脏标记:有未保存修改;保存成功清除,失败保留。 */
  dirty: boolean;
  /** in-flight 保存标记:保存期间禁用重复发起。 */
  saving: boolean;
  /** 保存侧轻量错误标记语义(非弹窗)。 */
  lastError: ClassroomSaveError;
  /** 恢复编排:读列表+指针,选定打开份(指针回落第一份)并载入其内容与语言。 */
  hydrate: () => Promise<void>;
  /** 新建编排:请求新建,成功追加列表并自动打开(空内容、默认语言)且写指针;失败按 outcome 分流。 */
  createCode: (name: string) => Promise<CreateCodeOutcome>;
  /** 切换编排:切换前 flush 当前份(失败停留原份),成功载入目标份并写指针(指针写失败静默降级)。 */
  selectCode: (codeId: string) => Promise<boolean>;
  /** 编辑编排:更新内容、置脏并清除旧错误标记;防抖排程由页面装配的控制器承载。 */
  setContent: (content: string) => void;
  /** 语言切换编排:置档并即时保存;失败回退原档且置脏。 */
  setLanguage: (language: ClassroomLanguage) => Promise<void>;
  /** 手动/防抖保存编排:按选中份定位保存;in-flight 合并;成功清脏,失败保脏并落错误标记。 */
  saveNow: () => Promise<boolean>;
  /** 离开 flush 编排:应用内离开/切换前调用,返回是否保存成功(失败不离开)。 */
  flushOnLeave: () => Promise<boolean>;
};

export const useClassroomStore = create<ClassroomState>()((_set, _get) => ({
  loaded: false,
  loadError: false,
  codes: [],
  selectedId: null,
  content: "",
  language: "python",
  dirty: false,
  saving: false,
  lastError: null,

  async hydrate() {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  async createCode(_name) {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  async selectCode(_codeId) {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  setContent(_content) {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  async setLanguage(_language) {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  async saveNow() {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },

  async flushOnLeave() {
    // 骨架占位:实现归 plan_and_implement
    throw new Error("尚未实现");
  },
}));
