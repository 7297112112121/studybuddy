"use client";

/**
 * 工作台屏组合层骨架:标题行(标题 + 添加卡片入口)与卡片区占位;
 * 三卡装配、空态/失败态与弹窗接线实现归 plan_and_implement。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { useWorkbenchScreen } from "./useWorkbenchScreen";

export default function WorkbenchScreen() {
  const t = useTranslations("workbench");
  useWorkbenchScreen();

  return (
    <main
      data-testid="workbench-screen"
      className="flex min-h-full flex-1 flex-col gap-6 p-4 text-foreground md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">
          {t("page.title")}
        </h1>
        <Button type="button" data-testid="add-card-open">
          {t("page.addCard")}
        </Button>
      </div>
      <div
        data-testid="workbench-cards"
        className="flex flex-col gap-6"
        aria-label={t("page.title")}
      />
    </main>
  );
}
