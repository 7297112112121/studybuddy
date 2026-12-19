"use client";

/**
 * 收纳日程弹层(纯展示 + 回调上抛):无计划日程候选单选列表,选中后确认
 * 收纳一次一条;候选取数与收纳编排由计划视图组合层承担。
 */
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import { formatPlanEntryTime } from "../../domain/linear";

type CollectEntryModalProps = {
  open: boolean;
  candidates: CalendarEntryView[];
  candidatesLoading: boolean;
  onCollect: (entryId: string) => void;
  onClose: () => void;
};

export function CollectEntryModal({
  open,
  candidates,
  candidatesLoading,
  onCollect,
  onClose,
}: CollectEntryModalProps) {
  const t = useTranslations("plan");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const confirmDisabled =
    candidatesLoading || candidates.length === 0 || selectedId === null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="max-w-[600px]" showCloseButton={false}>
        <DialogTitle>{t("collect.title")}</DialogTitle>
        <button
          type="button"
          aria-label={t("collect.close")}
          onClick={onClose}
          className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
        {candidatesLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("collect.loading")}
          </p>
        ) : candidates.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("collect.empty")}
          </p>
        ) : (
          <div
            role="listbox"
            aria-label={t("collect.title")}
            className="max-h-96 space-y-2 overflow-y-auto"
          >
            {candidates.map((candidate) => {
              const selected = candidate.id === selectedId;
              const timeText = formatPlanEntryTime({
                ...candidate,
                orderValue: null,
              });
              return (
                <button
                  type="button"
                  key={candidate.id}
                  role="option"
                  aria-selected={selected}
                  onClick={() => setSelectedId(selected ? null : candidate.id)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                    selected
                      ? "border-[#5B5BD6] bg-[#5B5BD6]/5"
                      : "hover:bg-muted"
                  }`}
                >
                  <span className="text-xs text-muted-foreground">
                    {candidate.date}
                  </span>
                  <span className="flex-1 truncate text-sm font-medium">
                    {candidate.title}
                  </span>
                  {timeText === null ? (
                    <span className="rounded-full bg-[#5B5BD6]/10 px-2 py-0.5 text-xs text-[#5B5BD6]">
                      {t("entryCard.unsetTime")}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#5B5BD6]/10 px-2 py-0.5 text-xs text-[#5B5BD6]">
                      {timeText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("collect.cancel")}
          </Button>
          <Button
            type="button"
            disabled={confirmDisabled}
            onClick={() => {
              if (selectedId !== null) onCollect(selectedId);
            }}
          >
            {t("collect.confirm")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
