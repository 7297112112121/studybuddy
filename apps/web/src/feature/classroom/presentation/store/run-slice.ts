import type { StateCreator } from "zustand";

import { API_ERROR } from "@/config/error";
import {
  openRunStream,
  postRunInput,
  postRunTerminate,
  startInteractiveRun,
} from "@/feature/classroom/requests";
import {
  CLASSROOM_INTERACTIVE_INPUT_MAX,
  isRunnableLanguage,
} from "@/feature/classroom/validation";
import type { ClassroomRunStreamEvent } from "@/feature/classroom/validation";
import type {
  ClassroomState,
  InteractiveInputOutcome,
  RunSlice,
} from "./types";

/** 交互运行切片:发起会话、下行流事件分流、输入提交与终止处置。 */
export const createRunSlice: StateCreator<ClassroomState, [], [], RunSlice> = (
  set,
  get,
) => {
  /** 交互流退订句柄:会话替换/终态/终止时关闭(幂等)。 */
  let unsubscribeStream: (() => void) | null = null;

  function closeStream(): void {
    const unsubscribe = unsubscribeStream;
    unsubscribeStream = null;
    unsubscribe?.();
  }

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
    runResult: null,
    runError: false,
    runNotice: null,
    interactiveSessionId: null,
    interactiveStatus: "idle",
    transcript: [],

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
  };
};
