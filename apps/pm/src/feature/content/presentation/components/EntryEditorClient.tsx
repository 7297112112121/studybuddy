"use client";

/**
 * 编辑页客户端组合层(ITEM-5 M-07 薄包装):路由 /entries/[id] 保留,
 * 详情装载后委托内嵌编辑窗口 EntryEditorPanel(树内单窗口同源编排,
 * D-03);装载失败提示保留。
 */
import { useCallback, useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { requestEntryDetail } from "../../requests";
import { EntryEditorPanel } from "./EntryEditorPanel";

type Props = { entryId: string };

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function EntryEditorClient({ entryId }: Props) {
  const [loaded, setLoaded] = useState<
    { path: string; content: string; version: number } | "error" | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const detail = await requestEntryDetail(entryId);
      const first = detail.files[0];
      setLoaded({
        path: first?.path ?? "",
        content: first?.content ?? "",
        version: detail.entry.version,
      });
    } catch (error) {
      setErrorMessage(failureMessage(error));
      setLoaded("error");
    }
  }, [entryId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loaded === null || loaded === "error") {
    return (
      <div className="mx-auto w-full max-w-4xl p-8">
        <h1 className="text-xl font-semibold">内容编辑</h1>
        {loaded === "error" && errorMessage ? (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">加载中…</p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      <h1 className="text-xl font-semibold">内容编辑</h1>
      <EntryEditorPanel
        entryId={entryId}
        path={loaded.path}
        initialContent={loaded.content}
        initialVersion={loaded.version}
      />
    </div>
  );
}
