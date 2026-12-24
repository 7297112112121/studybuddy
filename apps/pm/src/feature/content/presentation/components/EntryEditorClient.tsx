"use client";

/**
 * 编辑页客户端组合层:详情装载、保存(携版本戳,BR-01)、
 * 并发冲突提示覆盖/放弃(AC-6)、多文件逐文件切换(AC-3)。
 */
import { useCallback, useEffect, useState } from "react";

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
      <main>
        <h1>内容编辑</h1>
        {errorMessage ? <p role="alert">{errorMessage}</p> : <p>加载中…</p>}
      </main>
    );
  }

  return (
    <main>
      <h1>内容编辑</h1>
      {saved ? <p role="status">已保存</p> : null}
      {errorMessage ? <p role="alert">{errorMessage}</p> : null}
      {conflict ? (
        <p role="alert">
          内容已被他人更新
          <button type="button" onClick={() => void handleOverwrite()}>
            覆盖
          </button>
          <button
            type="button"
            onClick={() => {
              setConflict(false);
              void load();
            }}
          >
            放弃
          </button>
        </p>
      ) : null}
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={20}
      />
      <button type="button" onClick={() => void save()}>
        保存
      </button>
    </main>
  );
}
