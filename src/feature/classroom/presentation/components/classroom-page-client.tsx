"use client";

/**
 * 我的课堂客户端组合层:store 订阅与装配面。静默保存控制器(防抖 1.5s
 * 主通道+手动直通)、应用内离开 flush(capture 拦截内部链接,保存成功再跳、
 * 失败停留原页)、读取态/失败重试/空态引导条件呈现。
 */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo } from "react";

import { createAutoSaveController } from "@/feature/classroom/presentation/auto-save";
import { DraftEditor } from "@/feature/classroom/presentation/components/draft-editor";
import { DraftEmptyHint } from "@/feature/classroom/presentation/components/draft-empty-hint";
import { DraftToolbar } from "@/feature/classroom/presentation/components/draft-toolbar";
import { useClassroomStore } from "@/feature/classroom/presentation/store";

/** 静默保存防抖档位(BR-03 D 方案)。 */
const AUTO_SAVE_DELAY_MS = 1500;

export default function ClassroomPageClient() {
  const router = useRouter();
  const t = useTranslations("classroom");
  const content = useClassroomStore((s) => s.content);
  const language = useClassroomStore((s) => s.language);
  const saving = useClassroomStore((s) => s.saving);
  const lastError = useClassroomStore((s) => s.lastError);
  const loaded = useClassroomStore((s) => s.loaded);
  const loadError = useClassroomStore((s) => s.loadError);
  const emptyDraft = useClassroomStore((s) => s.emptyDraft);
  const hydrate = useClassroomStore((s) => s.hydrate);
  const setContent = useClassroomStore((s) => s.setContent);
  const setLanguage = useClassroomStore((s) => s.setLanguage);
  const flushOnLeave = useClassroomStore((s) => s.flushOnLeave);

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

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // 应用内离开 flush:capture 拦截站内链接(先于 Link 处理器),保存成功
  // 再跳转,失败停留原页(AC-5/D-07);站外链接与已拦事件不干预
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
      void (async () => {
        const ok = await flushOnLeave();
        if (ok) {
          router.push(href as Route);
        }
      })();
    };
    document.addEventListener("click", onCaptureClick, true);
    return () => document.removeEventListener("click", onCaptureClick, true);
  }, [router, flushOnLeave]);

  if (!loaded) {
    return (
      <main className="flex h-[calc(100vh-4rem)] items-center justify-center">
        {loadError ? (
          <div className="flex items-center gap-3">
            <span role="alert" className="text-sm text-destructive">
              {t("loadError")}
            </span>
            <button
              type="button"
              onClick={() => void hydrate()}
              className="rounded-lg bg-muted px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted/70"
            >
              {t("retry")}
            </button>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">{t("loading")}</span>
        )}
      </main>
    );
  }

  return (
    <main className="relative flex h-[calc(100vh-4rem)] flex-col">
      <DraftToolbar
        language={language}
        saving={saving}
        lastError={lastError}
        onLanguageChange={(next) => void setLanguage(next)}
        onSave={() => void useClassroomStore.getState().saveNow()}
      />
      <DraftEditor
        value={content}
        language={language}
        onChange={(next) => {
          setContent(next);
          autoSaveController.notifyEdit();
        }}
      />
      {emptyDraft ? <DraftEmptyHint /> : null}
    </main>
  );
}
