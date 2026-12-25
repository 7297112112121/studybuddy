"use client";

/**
 * 内容文件树组件(ITEM-5 M-05,D-01/D-02):目录→条目→包内文件三层
 * 渲染,目录/包节点展开折叠;包节点首次展开经 loadEntryDetail 惰性
 * 装载包内文件(缓存于 store,二次展开不再发请求);点击文件回调
 * onSelectFile 切换编辑窗口;条目删除入口随节点呈现(确认弹窗沿,D-05)。
 */
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import type { EntryFileView, EntryView } from "../../validation";
import {
  buildContentTree,
  type ContentDirNode,
  type ContentEntryNode,
} from "../tree";

export type SelectedFile = {
  entryId: string;
  path: string;
};

export type ContentTreeClientProps = {
  entries: EntryView[];
  /** 包内文件缓存(entryId → files),未装载的包条目无键 */
  filesByEntry: Record<string, EntryFileView[]>;
  selectedFile: SelectedFile | null;
  /** 展开条目节点时装载包内文件(store 编排,组件不等待完成) */
  loadEntryDetail: (entryId: string) => void;
  onSelectFile: (file: SelectedFile) => void;
  onDeleteEntry: (entryId: string) => void;
};

export function ContentTreeClient(props: ContentTreeClientProps) {
  const tree = buildContentTree(props.entries);
  const filesByEntry = props.filesByEntry ?? {};
  const [openEntryIds, setOpenEntryIds] = useState<Set<string>>(new Set());

  // 已有缓存文件的条目自动展开(D-02 缓存命中即呈现文件叶)。
  useEffect(() => {
    setOpenEntryIds((current) => {
      const merged = new Set(current);
      let changed = false;
      for (const entryId of Object.keys(filesByEntry)) {
        if (!merged.has(entryId)) {
          merged.add(entryId);
          changed = true;
        }
      }
      return changed ? merged : current;
    });
  }, [filesByEntry]);

  function handleEntryToggle(entryId: string, nextOpen: boolean): void {
    setOpenEntryIds((current) => {
      const next = new Set(current);
      if (nextOpen) {
        next.add(entryId);
      } else {
        next.delete(entryId);
      }
      return next;
    });
    if (nextOpen) {
      props.loadEntryDetail(entryId);
    }
  }

  function renderNode(
    node: ContentDirNode | { type: "entry"; entry: EntryView },
    depth: number,
  ) {
    if (node.type === "dir") {
      return (
        <DirNodeView
          key={`dir:${node.segment}:${depth}`}
          node={node}
          depth={depth}
          renderNode={renderNode}
        />
      );
    }
    return (
      <EntryNodeView
        key={`entry:${node.entry.id}`}
        node={node}
        open={openEntryIds.has(node.entry.id)}
        files={filesByEntry[node.entry.id] ?? []}
        selectedFile={props.selectedFile}
        onToggleOpen={(nextOpen) => handleEntryToggle(node.entry.id, nextOpen)}
        onSelectFile={props.onSelectFile}
        onDeleteEntry={props.onDeleteEntry}
        depth={depth}
      />
    );
  }

  return (
    <nav aria-label="内容文件树" className="flex flex-col">
      {tree.map((node) => renderNode(node, 0))}
      {props.entries.length === 0 ? (
        <p className="px-2 py-4 text-sm text-muted-foreground">
          暂无条目,点击右上角「新建」开始纳管。
        </p>
      ) : null}
    </nav>
  );
}

function DirNodeView(props: {
  node: ContentDirNode;
  depth: number;
  renderNode: (
    node: ContentDirNode | ContentEntryNode,
    depth: number,
  ) => React.ReactNode;
}) {
  return (
    <Collapsible defaultOpen className="mt-1">
      <CollapsibleTrigger
        className="flex w-full items-center gap-1 rounded px-2 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        style={{ paddingLeft: `${props.depth * 12 + 8}px` }}
      >
        <ChevronDown className="size-3.5 shrink-0" />
        {props.node.segment}
      </CollapsibleTrigger>
      <CollapsibleContent>
        {props.node.children.map((child) =>
          props.renderNode(child, props.depth + 1),
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function EntryNodeView(props: {
  node: ContentEntryNode;
  open: boolean;
  files: EntryFileView[];
  selectedFile: SelectedFile | null;
  onToggleOpen: (nextOpen: boolean) => void;
  onSelectFile: (file: SelectedFile) => void;
  onDeleteEntry: (entryId: string) => void;
  depth: number;
}) {
  const entry = props.node.entry;
  return (
    <Collapsible
      open={props.open}
      onOpenChange={props.onToggleOpen}
      className="mt-0.5"
    >
      <div
        className="flex items-center gap-1"
        style={{ paddingLeft: `${props.depth * 12}px` }}
      >
        <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-1 rounded px-2 py-1 text-sm transition-colors hover:text-primary">
          {props.open ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{entry.name}</span>
        </CollapsibleTrigger>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs text-muted-foreground hover:text-destructive"
            >
              删除
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{`确认删除「${entry.name}」?`}</AlertDialogTitle>
              <AlertDialogDescription>
                删除后树与导出不再包含该条目。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction onClick={() => props.onDeleteEntry(entry.id)}>
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <CollapsibleContent>
        {props.files.map((file) => {
          const selected =
            props.selectedFile?.entryId === entry.id &&
            props.selectedFile?.path === file.path;
          return (
            <button
              key={file.id}
              type="button"
              onClick={() =>
                props.onSelectFile({ entryId: entry.id, path: file.path })
              }
              className={`flex w-full items-center rounded px-2 py-1 text-left font-mono text-xs transition-colors ${
                selected
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              style={{ paddingLeft: `${(props.depth + 1) * 12 + 20}px` }}
            >
              {file.path}
            </button>
          );
        })}
      </CollapsibleContent>
    </Collapsible>
  );
}
