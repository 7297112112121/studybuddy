/**
 * 错题本客户端组合层(AXY-47):分布侧栏(≈33%)+清单主区(≈67%)双区块,
 * 空态/失败态呈现于内容行整体(BR-06,AC-4/AC-5);设计蓝本 studybuddyui/
 * layouts/wrong-book-page-layout(按主项目约定重写,禁止引用草稿区代码)。
 * 数据唯一来源 wrong-book-store,组件只订阅读取。
 */
"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useWrongBookStore } from "@/feature/practice/presentation/wrong-book-store";
import WrongReviewCard from "./WrongReviewCard";
import WrongStatsPanel from "./WrongStatsPanel";

export default function WrongBookClient() {
  const t = useTranslations("practice.wrongBook");
  const status = useWrongBookStore((s) => s.status);
  const records = useWrongBookStore((s) => s.records);
  const page = useWrongBookStore((s) => s.page);
  const hasMore = useWrongBookStore((s) => s.hasMore);
  const total = useWrongBookStore((s) => s.total);
  const stats = useWrongBookStore((s) => s.stats);
  const statsStatus = useWrongBookStore((s) => s.statsStatus);

  useEffect(() => {
    void useWrongBookStore
      .getState()
      .load()
      .catch(() => {});
  }, []);

  return (
    <div
      className="mx-auto flex min-h-0 w-full max-w-[1392px] flex-1 flex-col gap-8 p-6"
      data-testid="wrong-book-page"
    >
      {/* 1、页头 */}
      <header className="flex h-16 flex-none items-center justify-between rounded-xl border border-border bg-card px-6">
        <h1 className="text-lg font-semibold text-foreground">{t("title")}</h1>
        <span className="text-sm text-muted-foreground">
          {t("totalCount", { total })}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 gap-6">
        {/* 2、薄弱点分布区(侧栏 4 列≈33%) */}
        <aside
          className="flex min-h-0 min-w-0 w-1/3 flex-col rounded-xl border border-border bg-card p-6"
          data-testid="wrong-stats"
        >
          <h2 className="text-sm font-semibold text-foreground">
            {t("statsTitle")}
          </h2>
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
            {statsStatus === "error" ? (
              <p className="text-sm text-muted-foreground">{t("loadFailed")}</p>
            ) : statsStatus === "loading" ? (
              <p className="text-sm text-muted-foreground">…</p>
            ) : (
              <WrongStatsPanel items={stats} />
            )}
          </div>
        </aside>

        {/* 3、错题清单区(主区 8 列≈67%,含分页) */}
        <section
          className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl border border-border bg-card p-6"
          data-testid="wrong-list"
        >
          <h2 className="text-sm font-semibold text-foreground">
            {t("listTitle")}
          </h2>
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4">
            {status === "empty" ? (
              <p className="flex flex-1 items-center justify-center py-16 text-center text-sm text-muted-foreground">
                {t("empty")}
              </p>
            ) : status === "error" ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
                <p className="text-sm text-muted-foreground">
                  {t("loadFailed")}
                </p>
                <Button
                  variant="outline"
                  data-testid="wrong-book-retry"
                  onClick={() =>
                    void useWrongBookStore
                      .getState()
                      .retry()
                      .catch(() => {})
                  }
                >
                  {t("retry")}
                </Button>
              </div>
            ) : status === "loading" ? (
              <p className="flex flex-1 items-center justify-center py-16 text-center text-sm text-muted-foreground">
                …
              </p>
            ) : (
              <>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
                  {records.map((record) => (
                    <WrongReviewCard key={record.id} record={record} />
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    data-testid="wrong-book-prev"
                    onClick={() =>
                      void useWrongBookStore
                        .getState()
                        .changePage(page - 1)
                        .catch(() => {})
                    }
                  >
                    {t("prevPage")}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t("pageInfo", { page })}
                  </span>
                  <Button
                    variant="outline"
                    disabled={!hasMore}
                    data-testid="wrong-book-next"
                    onClick={() =>
                      void useWrongBookStore
                        .getState()
                        .changePage(page + 1)
                        .catch(() => {})
                    }
                  >
                    {t("nextPage")}
                  </Button>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
