"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { createAutoSaveController } from "@/feature/classroom/presentation/auto-save";
import {
  parseClassroomCodeParam,
  type ClassroomPageParams,
} from "@/feature/classroom/presentation/routes";
import { useClassroomStore } from "@/feature/classroom/presentation/store";
import type { ClassroomLanguage } from "@/feature/classroom/validation";

/** 静默保存防抖档位。 */
const AUTO_SAVE_DELAY_MS = 1500;

export function useClassroomPageClient(params: ClassroomPageParams = {}) {
  const router = useRouter();
  const content = useClassroomStore((s) => s.content);
  const language = useClassroomStore((s) => s.language);
  const saving = useClassroomStore((s) => s.saving);
  const runResult = useClassroomStore((s) => s.runResult);
  const runError = useClassroomStore((s) => s.runError);
  const runNotice = useClassroomStore((s) => s.runNotice);
  const lastError = useClassroomStore((s) => s.lastError);
  const loaded = useClassroomStore((s) => s.loaded);
  const loadError = useClassroomStore((s) => s.loadError);
  const codes = useClassroomStore((s) => s.codes);
  const selectedId = useClassroomStore((s) => s.selectedId);
  const hydrate = useClassroomStore((s) => s.hydrate);
  const flushOnLeave = useClassroomStore((s) => s.flushOnLeave);
  const interactiveStatus = useClassroomStore((s) => s.interactiveStatus);
  const transcript = useClassroomStore((s) => s.transcript);
  const hasActiveSession = useClassroomStore(
    (s) => s.interactiveSessionId !== null && s.interactiveStatus !== "exited",
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [terminateOpen, setTerminateOpen] = useState(false);
  const pendingLeaveRef = useRef<(() => void) | null>(null);

  // 离开前终止提醒(C-08):进行中交互运行时切换/离开先弹窗,确认终止后
  // 继续,取消停留;无会话直通
  const requestLeave = useCallback(
    (proceed: () => void) => {
      if (!hasActiveSession) {
        proceed();
        return;
      }
      pendingLeaveRef.current = proceed;
      flushSync(() => setTerminateOpen(true));
    },
    [hasActiveSession],
  );

  // 静默保存控制器:防抖主通道仅脏时触发;创建无副作用,useMemo 单例持有;
  // 模块单例动作经 getState 取用,不闭包订阅态
  const autoSaveController = useMemo(
    () =>
      createAutoSaveController({
        trigger: () => {
          const state = useClassroomStore.getState();
          return state.dirty ? state.saveNow() : Promise.resolve(true);
        },
        delayMs: AUTO_SAVE_DELAY_MS,
        schedule: (fn, ms) => {
          const id = setTimeout(fn, ms);
          return () => clearTimeout(id);
        },
      }),
    [],
  );

  const preferredCodeId = parseClassroomCodeParam(params);

  useEffect(() => {
    void hydrate(preferredCodeId);
  }, [hydrate, preferredCodeId]);

  // 应用内离开 flush:capture 拦截站内链接(先于 Link 处理器),保存成功
  // 再跳转,失败停留原页;站外链接与已拦事件不干预
  useEffect(() => {
    const onCaptureClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const anchor = target?.closest("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href?.startsWith("/")) return;
      event.preventDefault();
      event.stopPropagation();
      requestLeave(() => {
        void (async () => {
          const ok = await flushOnLeave();
          if (ok) {
            router.push(href as Route);
          }
        })();
      });
    };
    document.addEventListener("click", onCaptureClick, true);
    return () => document.removeEventListener("click", onCaptureClick, true);
  }, [router, flushOnLeave, requestLeave]);

  const openCreate = () => {
    flushSync(() => setCreateOpen(true));
  };
  const selectCode = (codeId: string) => {
    requestLeave(() => {
      void useClassroomStore.getState().selectCode(codeId);
    });
  };
  const changeLanguage = (next: ClassroomLanguage) => {
    void useClassroomStore.getState().setLanguage(next);
  };
  const saveNow = () => {
    void useClassroomStore.getState().saveNow();
  };
  const runInteractive = () => {
    void useClassroomStore.getState().runInteractive();
  };
  const changeContent = (next: string) => {
    useClassroomStore.getState().setContent(next);
    autoSaveController.notifyEdit();
  };
  const submitInteractiveInput = (text: string) => {
    void useClassroomStore.getState().submitInteractiveInput(text);
  };
  const createCode = (name: string) =>
    useClassroomStore.getState().createCode(name);
  const confirmTerminate = () => {
    setTerminateOpen(false);
    void (async () => {
      await useClassroomStore.getState().terminateInteractive();
      pendingLeaveRef.current?.();
      pendingLeaveRef.current = null;
    })();
  };
  const cancelTerminate = () => {
    setTerminateOpen(false);
    pendingLeaveRef.current = null;
  };

  return {
    content,
    language,
    saving,
    runResult,
    runError,
    runNotice,
    lastError,
    loaded,
    loadError,
    codes,
    selectedId,
    hydrate,
    interactiveStatus,
    transcript,
    createOpen,
    setCreateOpen,
    terminateOpen,
    openCreate,
    selectCode,
    changeLanguage,
    saveNow,
    runInteractive,
    changeContent,
    submitInteractiveInput,
    createCode,
    confirmTerminate,
    cancelTerminate,
  };
}
