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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  requestEntryCreate,
  requestEntryDelete,
  requestEntryRename,
  requestExport,
} from "../../requests";
import { useContentStore } from "../store";
import {
  composeFileName,
  FILE_SUFFIX_OPTIONS,
  selectedPathAfterRename,
} from "../tree";
import { ContentTreeClient, type SelectedFile } from "./ContentTreeClient";
import { EntryEditorPanel } from "./EntryEditorPanel";
import { RenameEntryDialog, type RenameSubmitInput } from "./RenameEntryDialog";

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
  const [newSuffix, setNewSuffix] = useState<string>(".md");
  const [newContent, setNewContent] = useState("");
  const [renamingEntryId, setRenamingEntryId] = useState<string | null>(null);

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

  // 重命名/移动编排(ITEM-7 D-03):对话框收集输入,409 双冲突与校验失败折算提示
  function handleRenameEntry(entryId: string): void {
    setNotice(null);
    setRenamingEntryId(entryId);
  }

  async function handleRenameSubmit(input: RenameSubmitInput): Promise<void> {
    if (renamingEntryId === null) {
      return;
    }
    try {
      await requestEntryRename(renamingEntryId, input);
      setNotice("已改名/移动");
      await loadEntries();
      // 命中当前编辑文件的条目时强制刷新文件缓存,窗口读最新路径与内容
      if (selectedFile?.entryId === renamingEntryId) {
        await loadEntryDetail(renamingEntryId, { force: true });
        // F-3 回流(T-R3):doc 换真名后选中路径跟随,编辑窗标题即时切换
        const updated = useContentStore
          .getState()
          .entries.find((item) => item.id === renamingEntryId);
        if (updated) {
          const nextPath = selectedPathAfterRename(updated, selectedFile.path);
          if (nextPath !== selectedFile.path) {
            setSelectedFile({ entryId: renamingEntryId, path: nextPath });
          }
        }
      }
    } catch (error) {
      setNotice(failureMessage(error));
    }
  }

  const renamingEntry =
    entries.find((item) => item.id === renamingEntryId) ?? null;

  async function handleCreate(): Promise<void> {
    setNotice(null);
    try {
      const detail = await requestEntryCreate({
        dir: newDir,
        name: newName,
        type: "doc",
        fileName: composeFileName(newName, newSuffix),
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
            loadEntryDetail={loadEntryDetail}
            onSelectFile={setSelectedFile}
            onDeleteEntry={(entryId) => void handleDelete(entryId)}
            onRenameEntry={handleRenameEntry}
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
      <RenameEntryDialog
        entry={renamingEntry}
        onClose={() => setRenamingEntryId(null)}
        onSubmit={handleRenameSubmit}
      />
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
              <Label htmlFor="entry-name">文件名称</Label>
              <div className="flex gap-2">
                <Input
                  id="entry-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <Select value={newSuffix} onValueChange={setNewSuffix}>
                  <SelectTrigger
                    className="w-24 shrink-0"
                    aria-label="文件尾缀"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FILE_SUFFIX_OPTIONS.map((suffix) => (
                      <SelectItem key={suffix} value={suffix}>
                        {suffix}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
