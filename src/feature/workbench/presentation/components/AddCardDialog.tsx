"use client";

/** 添加卡片弹窗:列出尚未添加的卡片并可点击追加到末尾。 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { AddCardDialogProps } from "./contracts";

export default function AddCardDialog({
  open,
  onOpenChange,
  addableCards,
  onAdd,
}: AddCardDialogProps) {
  const t = useTranslations("workbench.addDialog");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {addableCards.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("allAdded")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {addableCards.map((card) => (
              <li
                key={card.type}
                className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{card.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {card.description}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  data-testid={`add-card-${card.type}`}
                  onClick={() => onAdd(card.type)}
                >
                  {t("add")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
