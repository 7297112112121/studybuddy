"use client";

/**
 * 内容文件树组件(ITEM-5 M-05,D-01/D-02;ITEM-7 D-07 分型):目录按 type 分型
 * 渲染——doc=真实文件名叶节点(点击直开编辑,无伪目录壳),package=目录+
 * 包内文件叶,展开经 loadEntryDetail 惰性装载(缓存于 store);点击文件回调
 * onSelectFile 切换编辑窗口;条目改名/移动与删除入口随节点呈现(确认弹窗沿,D-05)。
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
  /** 装载条目文件缓存(store 编排);doc 选中前须 await(编辑窗挂载读 initialContent) */
  loadEntryDetail: (entryId: string) => Promise<void>;
  onSelectFile: (file: SelectedFile) => void;
  onDeleteEntry: (entryId: string) => void;
  /** 重命名/移动入口(ITEM-7 D-03/大改,对话框编排归页面) */
  onRenameEntry: (entryId: string) => void;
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
        loadEntryDetail={props.loadEntryDetail}
        onToggleOpen={(nextOpen) => handleEntryToggle(node.entry.id, nextOpen)}
        onSelectFile={props.onSelectFile}
        onDeleteEntry={props.onDeleteEntry}
        onRenameEntry={props.onRenameEntry}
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
  loadEntryDetail: (entryId: string) => Promise<void>;
  onToggleOpen: (nextOpen: boolean) => void;
  onSelectFile: (file: SelectedFile) => void;
  onDeleteEntry: (entryId: string) => void;
  onRenameEntry: (entryId: string) => void;
  depth: number;
}) {
  const entry = props.node.entry;
  // doc 分型(ITEM-7 D-07):文件即文件——直显真实文件名叶节点,点击直开编辑,
  // 无伪目录壳;package 维持目录+包内文件叶。
  if (entry.type === "doc") {
    const docPath = entry.fileName ?? entry.name;
    const docSelected =
      props.selectedFile?.entryId === entry.id &&
      props.selectedFile?.path === docPath;
    return (
      <div className="mt-0.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            // F-2 回流(T-R2):先装载正文再选中,编辑窗挂载时 initialContent 已就绪
            void Promise.resolve(props.loadEntryDetail(entry.id)).then(() => {
              props.onSelectFile({ entryId: entry.id, path: docPath });
            });
          }}
          className={`min-w-0 flex-1 truncate rounded px-2 py-1 text-left font-mono text-sm transition-colors ${
            docSelected
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "hover:text-primary"
          }`}
          style={{ paddingLeft: `${props.depth * 12 + 20}px` }}
        >
          {docPath}
        </button>
        <TreeEntryActions
          entry={entry}
          onDeleteEntry={props.onDeleteEntry}
          onRenameEntry={props.onRenameEntry}
        />
      </div>
    );
  }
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
        <TreeEntryActions
          entry={entry}
          onDeleteEntry={props.onDeleteEntry}
          onRenameEntry={props.onRenameEntry}
        />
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

/** 条目行尾动作组:重命名/移动入口(ITEM-7 D-03)+删除确认(沿 ITEM-5 D-05)。 */
function TreeEntryActions(props: {
  entry: EntryView;
  onDeleteEntry: (entryId: string) => void;
  onRenameEntry: (entryId: string) => void;
}) {
  return (
    <span className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
        onClick={() => props.onRenameEntry(props.entry.id)}
      >
        改名/移动
      </Button>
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
            <AlertDialogTitle>{`确认删除「${props.entry.name}」?`}</AlertDialogTitle>
            <AlertDialogDescription>
              删除后树与导出不再包含该条目。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => props.onDeleteEntry(props.entry.id)}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}
