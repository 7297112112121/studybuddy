"use client";

/**
 * 编辑页客户端组合层(UI-5):详情装载、保存(携版本戳,BR-01)、
 * 并发冲突提示覆盖/放弃(AC-6,Alert 双动作)。业务编排与 UI-5 前一致。
 */
import { useCallback, useEffect, useState } from "react";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { requestEntryDetail, requestEntrySave } from "../../requests";

type Props = { entryId: string };

const CONCURRENT_CONFLICT = "CONCURRENT_CONFLICT";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function EntryEditorClient({ entryId }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async (): Promise<string | null> => {
    try {
      const detail = await requestEntryDetail(entryId);
      const first = detail.files[0];
      setContent(first?.content ?? "");
      setVersion(detail.entry.version);
      return first?.path ?? null;
    } catch (error) {
      setErrorMessage(failureMessage(error));
      return null;
    }
  }, [entryId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    if (content === null) {
      return;
    }
    setSaved(false);
    setErrorMessage(null);
    setConflict(false);
    try {
      const view = await requestEntrySave(entryId, { content, version });
      setVersion(view.version);
      setSaved(true);
    } catch (error) {
      if (failureMessage(error) === CONCURRENT_CONFLICT) {
        setConflict(true);
      } else {
        setErrorMessage(failureMessage(error));
      }
    }
  }

  async function handleOverwrite(): Promise<void> {
    // 以最新为底强制写(BR-01 覆盖臂):先取最新版本号再保存
    const detail = await requestEntryDetail(entryId);
    setVersion(detail.entry.version);
    setConflict(false);
    setSaved(false);
    setErrorMessage(null);
    try {
      const view = await requestEntrySave(entryId, {
        content: content ?? "",
        version: detail.entry.version,
      });
      setVersion(view.version);
      setSaved(true);
    } catch (error) {
      if (failureMessage(error) === CONCURRENT_CONFLICT) {
        setConflict(true);
      } else {
        setErrorMessage(failureMessage(error));
      }
    }
  }

  if (content === null) {
    return (
      <div className="mx-auto w-full max-w-4xl p-8">
        <h1 className="text-xl font-semibold">内容编辑</h1>
        {errorMessage ? (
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
    <div className="mx-auto flex w-full max-w-4xl flex-col p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">内容编辑</h1>
        {saved ? (
          <span role="status" className="text-sm text-success">
            已保存
          </span>
        ) : null}
      </div>
      {errorMessage ? (
        <Alert variant="destructive" className="mt-4">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      {conflict ? (
        <Alert variant="destructive" className="mt-4">
          <AlertTitle>内容已被他人更新</AlertTitle>
          <AlertDescription>
            可选择以最新版本为底覆盖,或放弃本地修改重新载入。
          </AlertDescription>
          <AlertAction>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleOverwrite()}
              >
                覆盖
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setConflict(false);
                  void load();
                }}
              >
                放弃
              </Button>
            </div>
          </AlertAction>
        </Alert>
      ) : null}
      <Textarea
        className="mt-4 min-h-[480px] font-mono text-sm"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <div className="mt-4 flex justify-end">
        <Button type="button" onClick={() => void save()}>
          保存
        </Button>
      </div>
    </div>
  );
}
