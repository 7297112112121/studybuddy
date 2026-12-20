"use client";

/**
 * 我的课堂客户端组合层:store 订阅与装配面。左列(新建入口+代码列表)+
 * 编辑区布局,静默保存控制器(防抖 1.5s 主通道+手动直通)、应用内离开
 * flush(capture 拦截内部链接,保存成功再跳、失败停留原页)、读取态/失败
 * 重试/空态引导条件呈现。编排实现归实现期(骨架期 store action 为占位壳)。
 */
import { useTranslations } from "next-intl";

import { CodeList } from "@/feature/classroom/presentation/components/code-list";
import { CreateCodeDialog } from "@/feature/classroom/presentation/components/create-code-dialog";
import { DraftEditor } from "@/feature/classroom/presentation/components/draft-editor";
import { DraftEmptyHint } from "@/feature/classroom/presentation/components/draft-empty-hint";
import { DraftToolbar } from "@/feature/classroom/presentation/components/draft-toolbar";
import { RunOutputPanel } from "@/feature/classroom/presentation/components/run-output-panel";
import { TerminateConfirmDialog } from "@/feature/classroom/presentation/components/terminate-confirm-dialog";
import type { ClassroomPageParams } from "@/feature/classroom/presentation/routes";

import ClassroomLoadingView from "./ClassroomLoadingView";
import { useClassroomPageClient } from "./useClassroomPageClient";

export default function ClassroomPageClient({
  params,
}: {
  params?: ClassroomPageParams;
}) {
  const t = useTranslations("classroom");
  const {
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
  } = useClassroomPageClient(params ?? {});

  if (!loaded) {
    return (
      <ClassroomLoadingView
        loadError={loadError}
        onRetry={() => void hydrate()}
      />
    );
  }

  return (
    <main className="relative flex h-[calc(100vh-4rem)]">
      <aside className="flex w-60 flex-col gap-2 border-r p-3">
        <button
          type="button"
          data-testid="create-code-open"
          onClick={openCreate}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          {t("list.create")}
        </button>
        <CodeList codes={codes} selectedId={selectedId} onSelect={selectCode} />
      </aside>
      <div className="relative flex flex-1 flex-col">
        <DraftToolbar
          language={language}
          saving={saving}
          // 运行阶段保持可点以承载覆盖式重跑(BR-09);运行中反馈由输出面板承载
          running={false}
          lastError={lastError}
          onLanguageChange={changeLanguage}
          onSave={saveNow}
          onRun={runInteractive}
        />
        <DraftEditor
          value={content}
          language={language}
          onChange={changeContent}
        />
        <RunOutputPanel
          status={
            interactiveStatus === "running" || interactiveStatus === "awaiting"
              ? interactiveStatus
              : (runResult?.status ?? "idle")
          }
          result={runResult}
          runError={runError}
          runNotice={runNotice}
          transcript={transcript}
          awaitingHint={interactiveStatus === "awaiting"}
          inputEnabled={
            interactiveStatus === "running" || interactiveStatus === "awaiting"
          }
          onSubmitInput={submitInteractiveInput}
        />
        {codes.length === 0 ? <DraftEmptyHint /> : null}
      </div>
      <CreateCodeDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={createCode}
      />
      <TerminateConfirmDialog
        open={terminateOpen}
        onConfirm={confirmTerminate}
        onCancel={cancelTerminate}
      />
    </main>
  );
}
