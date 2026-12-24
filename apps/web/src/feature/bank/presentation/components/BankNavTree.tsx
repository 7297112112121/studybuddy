"use client";

/**
 * 题库侧边导航树:科目→章节两级分组;章节节点点击装载该章题目,当前
 * 读域章节高亮。
 */
import { useTranslations } from "next-intl";

import type { BankScope } from "@/feature/bank/presentation/store";
import type { BankSubjectView } from "@/feature/bank/validation";

export default function BankNavTree({
  tree,
  selectedScope,
  onChapterSelect,
}: {
  tree: BankSubjectView[];
  selectedScope: BankScope | null;
  onChapterSelect: (subject: string, chapter: string) => void;
}) {
  const t = useTranslations("bank");

  if (tree.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {t("page.emptyBank")}
      </p>
    );
  }

  return (
    <ul data-testid="bank-subject-list">
      {tree.map((subject) => (
        <li key={subject.subject} className="mb-4">
          <p className="mb-2 text-sm font-medium text-foreground">
            {subject.subject}
          </p>
          <ul>
            {subject.chapters.map((chapter) => {
              const selected =
                selectedScope !== null &&
                selectedScope.subject === subject.subject &&
                selectedScope.chapter === chapter.chapter;
              return (
                <li key={chapter.chapter}>
                  <button
                    type="button"
                    onClick={() =>
                      onChapterSelect(subject.subject, chapter.chapter)
                    }
                    aria-current={selected ? "true" : undefined}
                    className={`block w-full rounded-md px-2 py-1 text-left text-sm transition-colors ${
                      selected
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    }`}
                    data-testid="bank-chapter-node"
                  >
                    {chapter.chapter}({chapter.count})
                  </button>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
