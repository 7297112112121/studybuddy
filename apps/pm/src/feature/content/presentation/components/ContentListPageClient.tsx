"use client";

/**
 * 列表页客户端组合层(UI-5):订阅 store + 纯展示与写编排。
 * 目录分组(Collapsible,AC-1)、新建(Dialog)、导出(AC-4)、删除确认
 * (AlertDialog,BR-02)、空状态。业务编排与 UI-5 前保持一致。
 */
import { ChevronDown } from "lucide-react";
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { useContentStore } from "../store";
import {
  requestEntryCreate,
  requestEntryDelete,
  requestExport,
} from "../../requests";
import { CliTokenSection } from "./CliTokenSection";
import { ENTRY_DIRS, type EntryDir } from "../../validation";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ContentListPageClient() {
  const entries = useContentStore((state) => state.entries);
  const loading = useContentStore((state) => state.loading);
  const errorMessage = useContentStore((state) => state.errorMessage);
  const loadEntries = useContentStore((state) => state.loadEntries);
  const clearError = useContentStore((state) => state.clearError);

  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newDir, setNewDir] = useState<EntryDir>("docs/adr");
  const [newName, setNewName] = useState("");
  const [newContent, setNewContent] = useState("");

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleExport(): Promise<void> {
    setNotice(null);
    try {
      const result = await requestExport();
      setNotice(`已导出 ${result.count} 条(${result.exportedAt})`);
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleDelete(id: string): Promise<void> {
    setNotice(null);
    try {
      await requestEntryDelete(id);
      await loadEntries();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleCreate(): Promise<void> {
    setNotice(null);
    try {
      await requestEntryCreate({
        dir: newDir,
        name: newName,
        type: "doc",
        content: newContent,
      });
      setCreating(false);
      setNewName("");
      setNewContent("");
      await loadEntries();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">内容纳管</h1>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport()}
          >
            导出
          </Button>
          <Button type="button" onClick={() => setCreating(true)}>
            新建
          </Button>
        </div>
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
      <CliTokenSection />
      {ENTRY_DIRS.map((dir) => {
        const group = entries.filter((item) => item.dir === dir);
        if (group.length === 0) {
          return null;
        }
        return (
          <Collapsible key={dir} defaultOpen className="mt-6">
            <CollapsibleTrigger className="group flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              {dir}
              <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {group.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between px-4 py-3"
                  >
                    <a
                      href={`/entries/${item.id}`}
                      className="text-sm font-medium transition-colors hover:text-primary"
                    >
                      {item.name}
                    </a>
                    <div className="flex items-center gap-3">
                      <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{`v${item.version}`}</span>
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
                            <AlertDialogTitle>{`确认删除「${item.name}」?`}</AlertDialogTitle>
                            <AlertDialogDescription>
                              删除后列表与导出不再包含该条目。
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>取消</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => void handleDelete(item.id)}
                            >
                              删除
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        );
      })}
      {!loading && entries.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">
          暂无条目,点击右上角「新建」开始纳管。
        </p>
      ) : null}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新建条目</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="entry-dir">目录</Label>
              <select
                id="entry-dir"
                value={newDir}
                onChange={(e) => setNewDir(e.target.value as EntryDir)}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
              >
                {ENTRY_DIRS.map((dir) => (
                  <option key={dir} value={dir}>
                    {dir}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="entry-name">名称</Label>
              <Input
                id="entry-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="entry-content">初始正文</Label>
              <Textarea
                id="entry-content"
                rows={8}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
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
