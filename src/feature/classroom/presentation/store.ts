/**
 * 课堂代码业务数据客户端持有层:纯状态与读/写编排;编排 action 调统一
 * 接口客户端端点词汇(classroom/requests)发起请求,失败归一与保存语义
 * 内化本文件,本 store 是自身状态的唯一写手,组件只订阅读取。
 * 保存语义:静默自动(防抖+切语言即存)+手动即时;按选中份定位,快照绑定
 * 选中份;in-flight 期间重复发起合并丢弃,完成后仍脏保留待下次触发;离开
 * flush 即保存直通(失败不丢内容);指针写 best-effort 失败静默降级。
 * fetch reject 已由统一接口客户端契约切面(contract)归一进契约码,编排内
 * 无异常分支。
 */
import { create } from "zustand";

import { API_ERROR } from "@/config/error";
import {
  createClassroomCode as createClassroomCodeRequest,
  fetchClassroomCode,
  fetchClassroomCodes,
  putClassroomCode,
  putLastOpenedCode,
  runClassroomCode,
} from "@/feature/classroom/requests";
import { isRunnableLanguage } from "@/feature/classroom/validation";
import type {
  ClassroomCodeListItem,
  ClassroomLanguage,
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";

/** 保存侧轻量错误标记语义:save=保存失败(可重试),limit=超 64KB 上限。 */
export type ClassroomSaveError = "save" | "limit" | null;

/** 新建编排 outcome:字段错误 inline 呈现,技术失败标记可重试。 */
export type CreateCodeOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; retryable?: boolean };

/** 交互输入提交编排 outcome:字段错误 inline 呈现,技术失败标记可重试。 */
export type InteractiveInputOutcome =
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
  /** 运行态词汇:idle 可发起,running 进行中(同份单飞拦截依据)。 */
  runStatus: "idle" | "running";
  /** 最近一次运行终态结果:null 即尚无结果。 */
  runResult: ClassroomRunView | null;
  /** 运行技术失败轻标记(非弹窗)。 */
  runError: boolean;
  /** 运行说明提示词汇:unsupported 即语言不在可运行集合,null 无。 */
  runNotice: "unsupported" | null;
  /** 交互会话标识:null 即无进行中会话。 */
  interactiveSessionId: string | null;
  /** 交互会话态词汇:idle 无会话,running 执行中,awaiting 等待输入,exited 已退场。 */
  interactiveStatus: "idle" | "running" | "awaiting" | "exited";
  /** 交错呈现条目:输入回显与程序输出按序累积。 */
  transcript: ClassroomTranscriptItem[];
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
  /** 运行编排:语言可运行判定→快照固化当前内容发起→终态写回;运行中重复发起拦截,失败轻标记。 */
  runCode: () => Promise<void>;
  /** 交互运行编排:快照固化发起会话→订阅下行流→事件驱动交错呈现与终态;运行阶段重复发起=覆盖式重跑。 */
  runInteractive: () => Promise<void>;
  /** 输入提交编排:超限本地拒发不送达,送达会话进程;outcome 分流同新建。 */
  submitInteractiveInput: (text: string) => Promise<InteractiveInputOutcome>;
  /** 终止处置编排:终止会话并落已终止记录;覆盖式重跑与离开弹窗共用。 */
  terminateInteractive: () => Promise<boolean>;
};

/** in-flight 期间有保存请求到达(合并丢弃)标记:完成时据此保留脏标记。 */
let saveRequestedDuringFlight = false;

export const useClassroomStore = create<ClassroomState>()((set, get) => ({
  loaded: false,
  loadError: false,
  codes: [],
  selectedId: null,
  content: "",
  language: "python",
  dirty: false,
  saving: false,
  lastError: null,
  runStatus: "idle",
  runResult: null,
  runError: false,
  runNotice: null,
  interactiveSessionId: null,
  interactiveStatus: "idle",
  transcript: [],

  async hydrate() {
    const list = await fetchClassroomCodes();
    if (!list.ok) {
      set({ loaded: false, loadError: true });
      return;
    }
    const { items, lastOpenedCodeId } = list.data;
    const targetId = items.some((item) => item.id === lastOpenedCodeId)
      ? lastOpenedCodeId
      : (items[0]?.id ?? null);
    if (!targetId) {
      set({
        loaded: true,
        loadError: false,
        codes: items,
        selectedId: null,
        content: "",
        language: "python",
        dirty: false,
      });
      return;
    }
    const view = await fetchClassroomCode(targetId);
    if (!view.ok) {
      set({ loaded: false, loadError: true });
      return;
    }
    set({
      loaded: true,
      loadError: false,
      codes: items,
      selectedId: targetId,
      content: view.data.content ?? "",
      language: view.data.language,
      dirty: false,
    });
  },

  async createCode(name) {
    const result = await createClassroomCodeRequest({ name });
    if (!result.ok) {
      if (result.error === "CLASSROOM_CODE_NAME_DUPLICATE") {
        return {
          ok: false,
          fieldErrors: { name: "classroom.error.nameDuplicate" },
        };
      }
      if (result.error === API_ERROR.INVALID_INPUT && "fieldErrors" in result) {
        return { ok: false, fieldErrors: result.fieldErrors };
      }
      return { ok: false, retryable: true };
    }
    const view = result.data;
    const item: ClassroomCodeListItem = {
      id: view.id,
      name: view.name,
      language: view.language,
      updatedAt: view.updatedAt,
    };
    set({ codes: [...get().codes, item] });
    await get().selectCode(view.id);
    return { ok: true };
  },

  async selectCode(codeId) {
    if (!(await get().flushOnLeave())) {
      return false;
    }
    const result = await fetchClassroomCode(codeId);
    if (!result.ok) {
      return false;
    }
    set({
      selectedId: codeId,
      content: result.data.content ?? "",
      language: result.data.language,
      dirty: false,
      lastError: null,
    });
    // 指针写 best-effort:失败静默降级,不影响切换成功
    void putLastOpenedCode({ codeId });
    return true;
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
    const codeId = get().selectedId;
    if (!codeId) {
      return true;
    }
    if (get().saving) {
      saveRequestedDuringFlight = true;
      return false;
    }
    const snapshot = { content: get().content, language: get().language };
    saveRequestedDuringFlight = false;
    set({ saving: true });
    const result = await putClassroomCode(codeId, snapshot);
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
      current.selectedId === codeId &&
      current.content === snapshot.content &&
      current.language === snapshot.language
    ) {
      set({ dirty: false, lastError: null });
    }
    return true;
  },

  async flushOnLeave() {
    if (!get().dirty) {
      return true;
    }
    return get().saveNow();
  },

  async runCode() {
    if (get().runStatus === "running") {
      return;
    }
    if (!isRunnableLanguage(get().language)) {
      set({ runNotice: "unsupported" });
      return;
    }
    const codeId = get().selectedId;
    if (!codeId) {
      return;
    }
    const snapshot = {
      codeId,
      language: get().language,
      content: get().content,
    };
    set({ runStatus: "running", runError: false, runNotice: null });
    const result = await runClassroomCode(snapshot);
    set({ runStatus: "idle" });
    if (!result.ok) {
      set({ runError: true });
      return;
    }
    set({ runResult: result.data });
  },

  async runInteractive() {
    // TODO 实现占位:发起/订阅/覆盖式重跑编排随实现波次落盘
    throw new Error("NOT_IMPLEMENTED");
  },

  async submitInteractiveInput(): Promise<InteractiveInputOutcome> {
    // TODO 实现占位:超限本地拒发与送达编排随实现波次落盘
    throw new Error("NOT_IMPLEMENTED");
  },

  async terminateInteractive(): Promise<boolean> {
    // TODO 实现占位:终止处置编排随实现波次落盘
    throw new Error("NOT_IMPLEMENTED");
  },
}));
