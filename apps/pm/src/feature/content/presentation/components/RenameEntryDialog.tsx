"use client";

/**
 * 重命名/移动对话框(ITEM-7 D-03/D-14):doc 改目录+文件名,package 改
 * 目录+条目名;目录留空视为不变;提交经页面编排(requestEntryRename),
 * 409 双冲突与校验失败由页面折算提示。
 */
import { useState } from "react";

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

import type { EntryView } from "../../validation";

export type RenameSubmitInput = {
  dir?: string;
  name?: string;
  fileName?: string;
  version: number;
};

export type RenameEntryDialogProps = {
  /** 目标条目;null 即关闭 */
  entry: EntryView | null;
  onClose: () => void;
  /** 提交编排(页面侧接入请求层与刷新),失败以抛错表达由页面提示 */
  onSubmit: (input: RenameSubmitInput) => Promise<void>;
};

export function RenameEntryDialog(props: RenameEntryDialogProps) {
  const entry = props.entry;
  const [dir, setDir] = useState("");
  const [targetName, setTargetName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 以 entry 挂载为周期重置表单(key 重挂载亦可,这里显式预填)
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (entry && prefilledFor !== entry.id) {
    setPrefilledFor(entry.id);
    setDir(entry.dir);
    setTargetName(
      entry.type === "doc" ? (entry.fileName ?? entry.name) : entry.name,
    );
  }

  if (!entry) {
    return null;
  }
  const current = entry;

  async function handleSubmit(): Promise<void> {
    setSubmitting(true);
    try {
      await props.onSubmit({
        dir: dir === "" || dir === current.dir ? undefined : dir,
        ...(current.type === "doc"
          ? {
              fileName:
                targetName === "" ||
                targetName === (current.fileName ?? current.name)
                  ? undefined
                  : targetName,
            }
          : {
              name:
                targetName === "" || targetName === current.name
                  ? undefined
                  : targetName,
            }),
        version: current.version,
      });
      props.onClose();
    } catch {
      // 失败保持开启,提示由页面编排侧折算承载;对话框吞异常避免 unhandled rejection
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{`改名/移动「${entry.name}」`}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="rename-dir">目录路径(留空不变)</Label>
            <Input
              id="rename-dir"
              value={dir}
              onChange={(e) => setDir(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="rename-target">
              {entry.type === "doc" ? "文件名" : "条目名"}
              (留空不变)
            </Label>
            <Input
              id="rename-target"
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => props.onClose()}
            >
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              提交
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
