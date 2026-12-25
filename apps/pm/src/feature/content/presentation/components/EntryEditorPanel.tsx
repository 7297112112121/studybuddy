"use client";

/**
 * 内嵌编辑窗口组件(ITEM-5 M-06,D-03):树内单窗口编辑承载——保存
 * (PUT 携 path+content+version,BR-01)、409 冲突覆盖/放弃双动作、
 * 保存成功回调。编排语义与独立编辑页同源(冲突 Alert 形态沿用)。
 */
import { useState } from "react";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { requestEntryDetail, requestEntrySave } from "../../requests";

export type EntryEditorPanelProps = {
  entryId: string;
  /** 当前编辑的目标文件路径(包内相对路径) */
  path: string;
  initialContent: string;
  initialVersion: number;
  /** 保存成功后回调(页面据此刷新树/缓存) */
  onSaved?: () => void;
};

const CONCURRENT_CONFLICT = "CONCURRENT_CONFLICT";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function EntryEditorPanel(props: EntryEditorPanelProps) {
  const [content, setContent] = useState(props.initialContent);
  const [version, setVersion] = useState(props.initialVersion);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function save(overrides?: { version: number }): Promise<void> {
    setSaved(false);
    setErrorMessage(null);
    setConflict(false);
    try {
      const view = await requestEntrySave(props.entryId, {
        path: props.path,
        content,
        version: overrides?.version ?? version,
      });
      setVersion(view.version);
      setSaved(true);
      props.onSaved?.();
    } catch (error) {
      if (failureMessage(error) === CONCURRENT_CONFLICT) {
        setConflict(true);
      } else {
        setErrorMessage(failureMessage(error));
      }
    }
  }

  async function handleOverwrite(): Promise<void> {
    // 以最新为底强制写(BR-01 覆盖臂):先取最新版本号,本地内容保留
    const detail = await requestEntryDetail(props.entryId);
    await save({ version: detail.entry.version });
  }

  async function discardAndReload(): Promise<void> {
    // 放弃臂:重载该文件最新内容与版本,清除冲突
    const detail = await requestEntryDetail(props.entryId);
    const file =
      detail.files.find((item) => item.path === props.path) ?? detail.files[0];
    setContent(file?.content ?? "");
    setVersion(detail.entry.version);
    setConflict(false);
    setSaved(false);
    setErrorMessage(null);
  }

  return (
    <div className="flex h-full flex-col p-4">
      <div className="flex items-center justify-between">
        <p className="font-mono text-sm text-muted-foreground">{props.path}</p>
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
                onClick={() => void discardAndReload()}
              >
                放弃
              </Button>
            </div>
          </AlertAction>
        </Alert>
      ) : null}
      <Textarea
        className="mt-4 min-h-[480px] flex-1 font-mono text-sm"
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
