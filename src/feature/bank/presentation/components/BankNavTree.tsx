"use client";

/**
 * 题库侧边导航树:科目→章节两级分组;骨架壳——章节选中与列表装载的
 * 交互接线归编码阶段。
 */
import { useTranslations } from "next-intl";

import type { BankSubjectView } from "@/feature/bank/validation";

export default function BankNavTree({ tree }: { tree: BankSubjectView[] }) {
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
            {subject.chapters.map((chapter) => (
              <li key={chapter.chapter}>
                <button
                  type="button"
                  className="block w-full rounded-md px-2 py-1 text-left text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  data-testid="bank-chapter-node"
                >
                  {chapter.chapter}({chapter.count})
                </button>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
