"use client";

/**
 * 列表页客户端组合层(ITEM-5 M-04 两栏重构):header 导出/新建保留,
 * 左侧内容文件树(ContentTreeClient)+ 右侧编辑区(EntryEditorPanel);
 * 新建目录由固定枚举改文本输入(BR-05 放宽,D-07),建后直进编辑(D-04)。
 */
import { useEffect, useState } from "react";

import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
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
import { Textarea } from "@/components/ui/textarea";

import {
  requestEntryCreate,
  requestEntryDelete,
  requestExport,
} from "../../requests";
import { useContentStore } from "../store";
import { ContentTreeClient, type SelectedFile } from "./ContentTreeClient";
import { EntryEditorPanel } from "./EntryEditorPanel";

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ContentListPageClient() {
  const entries = useContentStore((state) => state.entries);
  const filesByEntry = useContentStore((state) => state.filesByEntry);
  const errorMessage = useContentStore((state) => state.errorMessage);
  const loadEntries = useContentStore((state) => state.loadEntries);
  const loadEntryDetail = useContentStore((state) => state.loadEntryDetail);
  const clearError = useContentStore((state) => state.clearError);

  const [notice, setNotice] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [creating, setCreating] = useState(false);
  const [newDir, setNewDir] = useState("docs/other");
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
      setSelectedFile((current) => (current?.entryId === id ? null : current));
      await loadEntries();
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  async function handleCreate(): Promise<void> {
    setNotice(null);
    try {
      const detail = await requestEntryCreate({
        dir: newDir,
        name: newName,
        type: "doc",
        content: newContent,
      });
      setCreating(false);
      setNewName("");
      setNewContent("");
      await loadEntries();
      // 建后直进编辑(D-04):先装载文件缓存再选中,保证编辑窗口
      // 挂载时 initialContent 已就绪(面板状态仅在挂载时初始化)。
      const firstPath = detail.files[0]?.path;
      if (firstPath) {
        await loadEntryDetail(detail.entry.id, { force: true });
        setSelectedFile({ entryId: detail.entry.id, path: firstPath });
      }
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  // 保存成功回调:强制刷新该条目文件缓存(D-02),树与窗口读最新内容。
  function handleSaved(): void {
    if (!selectedFile) {
      return;
    }
    void loadEntryDetail(selectedFile.entryId, { force: true });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between px-6 py-4">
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
        <Alert role="status" className="mx-6">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {errorMessage ? (
        <Alert variant="destructive" className="mx-6 mt-4">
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
      <div className="flex min-h-0 flex-1">
        <aside className="w-64 shrink-0 overflow-y-auto border-r border-border px-2 py-2">
          <ContentTreeClient
            entries={entries}
            filesByEntry={filesByEntry}
            selectedFile={selectedFile}
            loadEntryDetail={(entryId) => {
              void loadEntryDetail(entryId);
            }}
            onSelectFile={setSelectedFile}
            onDeleteEntry={(entryId) => void handleDelete(entryId)}
          />
        </aside>
        <section className="min-w-0 flex-1">
          {selectedFile ? (
            <EntryEditorPanel
              key={`${selectedFile.entryId}:${selectedFile.path}`}
              entryId={selectedFile.entryId}
              path={selectedFile.path}
              initialContent={
                filesByEntry[selectedFile.entryId]?.find(
                  (file) => file.path === selectedFile.path,
                )?.content ?? ""
              }
              initialVersion={
                entries.find((item) => item.id === selectedFile.entryId)
                  ?.version ?? 0
              }
              onSaved={handleSaved}
            />
          ) : (
            <p className="p-8 text-sm text-muted-foreground">
              左侧选择文件开始编辑。
            </p>
          )}
        </section>
      </div>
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
              <Input
                id="entry-dir"
                value={newDir}
                onChange={(e) => setNewDir(e.target.value)}
              />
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
