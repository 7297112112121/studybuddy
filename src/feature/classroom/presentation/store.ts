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
  openRunStream,
  postRunInput,
  postRunTerminate,
  putClassroomCode,
  putLastOpenedCode,
  startInteractiveRun,
} from "@/feature/classroom/requests";
import {
  CLASSROOM_INTERACTIVE_INPUT_MAX,
  isRunnableLanguage,
} from "@/feature/classroom/validation";
import type {
  ClassroomCodeListItem,
  ClassroomLanguage,
  ClassroomRunStreamEvent,
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";
import type { ClassroomChangedData } from "@/share/ai/classroom-events";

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
  /** 恢复编排:读列表+指针,选定打开份并载入其内容与语言;传入定位参数时优先匹配该份。 */
  hydrate: (preferredCodeId?: string | null) => Promise<void>;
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
  /** 交互运行编排(单入口统一通道):快照固化发起会话→订阅下行流→事件驱动交错呈现与终态;运行阶段重复发起=覆盖式重跑。 */
  runInteractive: () => Promise<void>;
  /** 输入提交编排:超限本地拒发不送达,送达会话进程;outcome 分流同新建。 */
  submitInteractiveInput: (text: string) => Promise<InteractiveInputOutcome>;
  /** 终止处置编排:终止会话并落已终止记录;覆盖式重跑与离开弹窗共用。 */
  terminateInteractive: () => Promise<boolean>;
  /** AI 事件整域失效入口(D-12):重取列表与选中份内容,选中份保持。 */
  invalidateAll: () => Promise<void>;
  /** AI 课堂变更事件编排:created 重取+自动打开+指针写(BR-11);deleted
   *  重取+回落第一份(U-2-2a);updated 即时呈现;dirty 不覆盖编辑器
   *  (U-2-3a)。 */
  onClassroomChanged: (data: ClassroomChangedData) => Promise<void>;
  /** 对话轮 flush 钩子(BR-10,U-2-1a):dirty 时按选中份快照静默保存;
   *  失败静默内化不阻塞对话轮(best-effort,TR-04)。 */
  flushForAiRound: () => Promise<void>;
};

/** in-flight 期间有保存请求到达(合并丢弃)标记:完成时据此保留脏标记。 */
let saveRequestedDuringFlight = false;

/** 交互流退订句柄:模块级瞬态,会话替换/终态/终止时关闭(幂等)。 */
let unsubscribeStream: (() => void) | null = null;

function closeStream(): void {
  const unsubscribe = unsubscribeStream;
  unsubscribeStream = null;
  unsubscribe?.();
}

export const useClassroomStore = create<ClassroomState>()((set, get) => {
  /** 下行流事件分流:输出/等待提示驱动交错呈现与状态迁移,exit/error 收口退订。 */
  function handleStreamEvent(event: ClassroomRunStreamEvent): void {
    switch (event.type) {
      case "stage":
        return;
      case "output": {
        const wasAwaiting = get().interactiveStatus === "awaiting";
        set({
          transcript: [
            ...get().transcript,
            {
              kind: event.stream === "stderr" ? "error" : "output",
              text: event.chunk,
            },
          ],
          ...(wasAwaiting ? { interactiveStatus: "running" } : {}),
        });
        return;
      }
      case "waitingHint":
        if (get().interactiveStatus === "running") {
          set({ interactiveStatus: "awaiting" });
        }
        return;
      case "exit":
        closeStream();
        set({
          interactiveStatus: "exited",
          interactiveSessionId: null,
          runResult: {
            runId: "",
            status: event.status,
            stdout: null,
            stderr: null,
            durationMs: event.durationMs,
            truncated: false,
            message: event.message,
          },
        });
        return;
      case "error":
        closeStream();
        set({
          runError: true,
          interactiveStatus: "exited",
          interactiveSessionId: null,
        });
        return;
    }
  }

  return {
    loaded: false,
    loadError: false,
    codes: [],
    selectedId: null,
    content: "",
    language: "python",
    dirty: false,
    saving: false,
    lastError: null,
    runResult: null,
    runError: false,
    runNotice: null,
    interactiveSessionId: null,
    interactiveStatus: "idle",
    transcript: [],

    async hydrate(preferredCodeId) {
      const list = await fetchClassroomCodes();
      if (!list.ok) {
        set({ loaded: false, loadError: true });
        return;
      }
      const { items, lastOpenedCodeId } = list.data;
      const preferredId =
        preferredCodeId && items.some((item) => item.id === preferredCodeId)
          ? preferredCodeId
          : null;
      const targetId =
        preferredId ??
        (items.some((item) => item.id === lastOpenedCodeId)
          ? lastOpenedCodeId
          : (items[0]?.id ?? null));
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
      if (preferredId) {
        void putLastOpenedCode({ codeId: preferredId });
      }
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
        if (
          result.error === API_ERROR.INVALID_INPUT &&
          "fieldErrors" in result
        ) {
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

    async runInteractive() {
      if (!isRunnableLanguage(get().language)) {
        set({ runNotice: "unsupported" });
        return;
      }
      const codeId = get().selectedId;
      if (!codeId) {
        return;
      }
      // 覆盖式重跑:运行阶段再次发起必须终止旧会话并开新会话(BR-09);
      // 先终止落记录再关闭订阅,订阅取消不使终止失效
      const previousSessionId = get().interactiveSessionId;
      if (previousSessionId) {
        await postRunTerminate({ sessionId: previousSessionId });
        closeStream();
      }
      const snapshot = {
        codeId,
        language: get().language,
        content: get().content,
      };
      const result = await startInteractiveRun(snapshot);
      if (!result.ok) {
        set({
          runError: true,
          interactiveStatus: "idle",
          interactiveSessionId: null,
          transcript: [],
        });
        return;
      }
      set({
        interactiveSessionId: result.data.sessionId,
        interactiveStatus: "running",
        transcript: [],
        runError: false,
        runNotice: null,
      });
      unsubscribeStream = openRunStream(result.data.sessionId, {
        onEvent: handleStreamEvent,
        onError: () => {
          closeStream();
          set({
            runError: true,
            interactiveStatus: "exited",
            interactiveSessionId: null,
          });
        },
      });
    },

    async submitInteractiveInput(text): Promise<InteractiveInputOutcome> {
      if (text.length > CLASSROOM_INTERACTIVE_INPUT_MAX) {
        return {
          ok: false,
          fieldErrors: { text: "classroom.error.inputTooLong" },
        };
      }
      const sessionId = get().interactiveSessionId;
      if (!sessionId || get().interactiveStatus === "exited") {
        return { ok: false, retryable: true };
      }
      const result = await postRunInput({ sessionId, text });
      if (!result.ok) {
        if (
          result.error === API_ERROR.INVALID_INPUT &&
          "fieldErrors" in result
        ) {
          return { ok: false, fieldErrors: result.fieldErrors };
        }
        return { ok: false, retryable: true };
      }
      set({
        transcript: [...get().transcript, { kind: "input", text }],
      });
      return { ok: true };
    },

    async terminateInteractive(): Promise<boolean> {
      const sessionId = get().interactiveSessionId;
      if (!sessionId || get().interactiveStatus === "exited") {
        return false;
      }
      const result = await postRunTerminate({ sessionId });
      closeStream();
      if (!result.ok) {
        set({
          runError: true,
          interactiveStatus: "exited",
          interactiveSessionId: null,
        });
        return false;
      }
      set({ interactiveStatus: "exited", interactiveSessionId: null });
      return true;
    },

    async invalidateAll() {
      // 整域失效(D-12):重取列表与选中份内容,选中份保持;失败静默保持现场
      const list = await fetchClassroomCodes();
      if (!list.ok) {
        return;
      }
      set({ codes: list.data.items, loaded: true, loadError: false });
      const codeId = get().selectedId;
      if (!codeId) {
        return;
      }
      const view = await fetchClassroomCode(codeId);
      if (!view.ok || get().dirty) {
        return;
      }
      set({
        content: view.data.content ?? "",
        language: view.data.language,
        dirty: false,
      });
    },

    async onClassroomChanged(data) {
      const list = await fetchClassroomCodes();
      if (!list.ok) {
        return;
      }
      set({ codes: list.data.items });
      if (data.action === "created") {
        // BR-11:AI 新建成功自动打开,selectCode 内含指针写(best-effort)
        if (list.data.items.some((item) => item.id === data.codeId)) {
          await get().selectCode(data.codeId);
        }
        return;
      }
      if (data.action === "deleted") {
        if (get().selectedId === data.codeId) {
          // U-2-2a:当前打开份被删,回落列表第一份;空态清编辑器
          const fallback = list.data.items[0]?.id ?? null;
          if (fallback) {
            await get().selectCode(fallback);
          } else {
            set({
              selectedId: null,
              content: "",
              language: "python",
              dirty: false,
            });
          }
        }
        return;
      }
      // updated/renamed:选中份即时呈现;dirty 保护不覆盖编辑器(U-2-3a)
      if (get().selectedId === data.codeId && !get().dirty) {
        const view = await fetchClassroomCode(data.codeId);
        if (view.ok) {
          set({
            content: view.data.content ?? "",
            language: view.data.language,
            dirty: false,
          });
        }
      }
    },

    async flushForAiRound() {
      // BR-10/U-2-1a:dirty 时按选中份快照静默保存;失败静默内化(saveNow
      // 保脏落标记),不阻塞对话轮(best-effort,TR-04)
      if (get().dirty) {
        await get().saveNow();
      }
    },
  };
});
