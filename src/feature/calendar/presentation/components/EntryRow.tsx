"use client";

/**
 * 条目行组合层：行文案与删除操作接线；删除走删除确认链
 * （useEntryDeleteConfirm），确认层无额外输入；无时间条目且传入点行回调时
 * 行主体可点进编辑，带时间条目行主体不可交互（编辑仅周视图色块）。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { CalendarEntryView } from "@/feature/calendar/validation";

import { daySegments } from "../../domain/datetime";
import { useEntryDeleteConfirm } from "../actions/forms";
import EntryDeleteConfirm from "./EntryDeleteConfirm";

type EntryRowProps = {
  entry: CalendarEntryView;
  /** 传入时替代时间前缀展示于行首（右栏未安排卡显示周几）。 */
  leadingText?: string;
  /** 今日安排卡当天日期：传入时展示该条目在当天的覆盖段文案。 */
  referenceDate?: string;
  /** 传入时无时间条目行主体可点进编辑（右栏未安排卡点行）。 */
  onRowEdit?: () => void;
};

export default function EntryRow({
  entry,
  leadingText,
  referenceDate,
  onRowEdit,
}: EntryRowProps) {
  const t = useTranslations("calendar");
  const {
    confirmOpen,
    openConfirm,
    closeConfirm,
    isDeleting,
    deleteError,
    confirmDelete,
  } = useEntryDeleteConfirm();

  const segment =
    referenceDate === undefined
      ? undefined
      : daySegments(entry).find((item) => item.date === referenceDate);
  const time = leadingText ?? segment?.label ?? null;
  const rowEditable = entry.startTime === null && onRowEdit !== undefined;

  return (
    <li className="flex items-start gap-2 py-1.5">
      <span className="w-24 shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground">
        {time}
      </span>
      {/* 时间轨：竖线贯通行高，节点对齐行首——无时间条目留空时间格，
          但仍占轨上节点（条目在场即有事项，与时间无关） */}
      <span aria-hidden="true" className="relative w-3 shrink-0 self-stretch">
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-border" />
        <span className="absolute left-1/2 top-2 size-1.5 -translate-x-1/2 rounded-full bg-primary" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
        <div className="flex items-center justify-between gap-2">
          {rowEditable ? (
            <button
              type="button"
              onClick={onRowEdit}
              className="min-w-0 cursor-pointer truncate text-left text-sm font-medium hover:text-primary"
            >
              {entry.title}
            </button>
          ) : (
            <span className="truncate text-sm font-medium">{entry.title}</span>
          )}
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={openConfirm}
            >
              {t("entry.delete")}
            </Button>
            <EntryDeleteConfirm
              open={confirmOpen}
              title={entry.title}
              isPending={isDeleting}
              onCancel={closeConfirm}
              onConfirm={() => confirmDelete(entry.id)}
            />
          </div>
        </div>
        {deleteError && (
          <p role="alert" className="text-destructive text-sm">
            {t("error.deleteFailed")}
          </p>
        )}
      </div>
    </li>
  );
}
