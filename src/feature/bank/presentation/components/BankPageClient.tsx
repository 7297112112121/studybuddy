"use client";

/**
 * 题库页组合层:侧树 + 章节概览栏 + 题目列表(布局蓝本 bank-page-layout);
 * 数据经 store 订阅,空态/失败态就地呈现。骨架壳:章节选中、详情展开与
 * 清除确认的交互接线归编码阶段。
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useBankStore } from "@/feature/bank/presentation/store";
import BankNavTree from "./BankNavTree";
import QuestionList from "./QuestionList";

export default function BankPageClient() {
  const t = useTranslations("bank");
  const tree = useBankStore((s) => s.tree);
  const questions = useBankStore((s) => s.questions);
  const loadError = useBankStore((s) => s.loadError);
  const scope = useBankStore((s) => s.scope);

  return (
    <div className="flex h-full min-h-0 gap-6 p-6" data-testid="bank-page">
      <aside
        className="flex w-60 flex-none flex-col gap-2"
        data-testid="bank-nav-tree"
      >
        <p className="text-sm font-medium text-muted-foreground">
          {t("page.navLabel")}
        </p>
        <BankNavTree tree={tree} />
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-6">
        <div
          className="flex h-16 flex-none items-center rounded-lg border border-border bg-muted/40 px-6"
          data-testid="bank-chapter-bar"
        >
          <span className="text-sm font-medium text-foreground">
            {t("page.chapterOverview")}
          </span>
        </div>
        <div className="min-h-0 flex-1" data-testid="bank-question-list">
          {loadError ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-4 py-16 text-center"
            >
              <p className="text-sm text-muted-foreground">
                {t("page.loadFailed")}
              </p>
              <Button
                onClick={() =>
                  void (scope
                    ? useBankStore
                        .getState()
                        .loadQuestions(scope.subject, scope.chapter)
                    : useBankStore.getState().loadTree())
                }
              >
                {t("page.retry")}
              </Button>
            </div>
          ) : questions.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {t("page.emptyChapter")}
            </p>
          ) : (
            <QuestionList questions={questions} />
          )}
        </div>
      </div>
    </div>
  );
}
