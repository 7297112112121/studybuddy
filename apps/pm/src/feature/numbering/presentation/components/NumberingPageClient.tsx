"use client";

/**
 * 编号管理页客户端组合层(UI-5):订阅 store + 纯展示与写编排。
 * 类型列表行卡化含内置徽标(AC-1)、新增自定义类型(Dialog,BR-03)、
 * 取号(BR-04/AC-3)、基线录入(BR-06/AC-6)、软删确认(AlertDialog,BR-05)、
 * 占用列表(AC-4)。业务编排与 UI-5 前一致。
 */
import { useEffect, useState } from "react";

import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  requestBaselineUpdate,
  requestIssueNumber,
  requestNumberingTypeCreate,
  requestNumberingTypeDelete,
} from "../../requests";
import { NUMBERING_ERROR } from "../../error";
import { TYPE_KEY_RE, type NumberingTypeView } from "../../validation";
import { useNumberingStore } from "../store";

/** 域错误码折算中文提示;未识别码原样透出(如 UNAUTHORIZED)。 */
const ERROR_TEXT: Record<string, string> = {
  [NUMBERING_ERROR.TYPE_KEY_TAKEN]: "该前缀已被占用(含已删除类型),换一个",
  [NUMBERING_ERROR.BASELINE_SHRINK]: "基线只增不减,新值不能小于当前值",
  [NUMBERING_ERROR.ISSUE_CONFLICT]: "取号冲突,请重试",
};

function failureMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return ERROR_TEXT[message] ?? message;
}

export function NumberingPageClient() {
  const types = useNumberingStore((state) => state.types);
  const issued = useNumberingStore((state) => state.issued);
  const selectedTypeId = useNumberingStore((state) => state.selectedTypeId);
  const loading = useNumberingStore((state) => state.loading);
  const errorMessage = useNumberingStore((state) => state.errorMessage);
  const loadTypes = useNumberingStore((state) => state.loadTypes);
  const selectType = useNumberingStore((state) => state.selectType);
  const clearError = useNumberingStore((state) => state.clearError);

  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [baselineDraft, setBaselineDraft] = useState<Record<string, string>>(
    {},
  );

  useEffect(() => {
    void loadTypes();
  }, [loadTypes]);

  async function handleCreate(): Promise<void> {
    setNotice(null);
    if (!TYPE_KEY_RE.test(newKey)) {
      setNotice("前缀须为大写字母 2-10 个");
      return;
    }
    try {
      await requestNumberingTypeCreate({ typeKey: newKey });
      setCreating(false);
      setNewKey("");
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleIssue(type: NumberingTypeView): Promise<void> {
    setNotice(null);
    try {
      const result = await requestIssueNumber(type.id);
      setNotice(`已取号 ${type.typeKey}-${result.number}`);
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleDelete(typeId: string): Promise<void> {
    setNotice(null);
    try {
      await requestNumberingTypeDelete(typeId);
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleBaseline(type: NumberingTypeView): Promise<void> {
    setNotice(null);
    const raw = baselineDraft[type.id];
    if (raw === undefined || raw === "") {
      setNotice("请填写基线数值");
      return;
    }
    try {
      await requestBaselineUpdate(type.id, { baselineMax: Number(raw) });
      await loadTypes();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  const selected = types.find((t) => t.id === selectedTypeId) ?? null;

  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">编号管理</h1>
        <Button type="button" onClick={() => setCreating(true)}>
          新增类型
        </Button>
      </header>
      {notice ? (
        <Alert role="status" className="mt-4">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {errorMessage ? (
        <Alert variant="destructive" className="mt-4">
          <AlertDescription>{errorMessage}</AlertDescription>
          <AlertAction>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearError}
            >
              关闭
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      {loading ? (
        <p className="mt-4 text-sm text-muted-foreground">加载中…</p>
      ) : null}
      <section className="mt-6">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          编号类型
        </h2>
        <div className="flex flex-col gap-3">
          {types.map((type) => (
            <div
              key={type.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3"
            >
              <button
                type="button"
                onClick={() => void selectType(type.id)}
                title="查看占用列表"
                className="font-mono text-sm font-semibold transition-colors hover:text-primary"
              >
                {type.typeKey}
              </button>
              {type.isBuiltin ? (
                <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  内置
                </span>
              ) : null}
              <span className="text-sm text-muted-foreground">{`基线 ${type.baselineMax}`}</span>
              <span className="text-sm text-muted-foreground">{`已发 ${type.issuedCount}`}</span>
              <div className="ml-auto flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleIssue(type)}
                >
                  取号
                </Button>
                <Input
                  className="h-8 w-24"
                  aria-label="基线数值"
                  placeholder="基线"
                  value={baselineDraft[type.id] ?? ""}
                  onChange={(e) =>
                    setBaselineDraft({
                      ...baselineDraft,
                      [type.id]: e.target.value,
                    })
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleBaseline(type)}
                >
                  保存基线
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      删除
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{`确认删除类型「${type.typeKey}」?`}</AlertDialogTitle>
                      <AlertDialogDescription>
                        已发编号记录保留,类型不再可用。
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => void handleDelete(type.id)}
                      >
                        删除
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          ))}
          {!loading && types.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无编号类型。</p>
          ) : null}
        </div>
      </section>
      {selected ? (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">
            {`${selected.typeKey} 占用列表`}
          </h2>
          {issued.length === 0 ? (
            <p className="text-sm text-muted-foreground">尚无已发编号。</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {issued.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <span className="font-mono font-medium">{`${selected.typeKey}-${item.number}`}</span>
                  <span className="text-muted-foreground">{`${item.issuedAt} 已占用`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <p className="mt-8 text-sm text-muted-foreground">
          点击类型前缀查看占用列表
        </p>
      )}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>新增编号类型</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="type-key">前缀(大写字母 2-10)</Label>
              <Input
                id="type-key"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreating(false)}
              >
                取消
              </Button>
              <Button type="submit">创建</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
