"use client";

/**
 * 长内容块展示:短内容直接呈现,超长内容折叠并提供展开/收起控件,
 * 不静默截断。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

const LONG_CONTENT_THRESHOLD = 300;
const COLLAPSED_PREVIEW_LENGTH = 300;

type ObservabilitySnapshotBlockProps = {
  title: string;
  content: string;
};

export default function ObservabilitySnapshotBlock({
  title,
  content,
}: ObservabilitySnapshotBlockProps) {
  const t = useTranslations("admin");
  const [expanded, setExpanded] = useState(false);
  const isLong = content.length > LONG_CONTENT_THRESHOLD;
  const visibleContent =
    isLong && !expanded
      ? `${content.slice(0, COLLAPSED_PREVIEW_LENGTH)}…`
      : content;

  return (
    <section
      aria-label={title}
      className="rounded-lg border border-border bg-card p-4"
    >
      <h3 className="text-sm font-medium text-card-foreground">{title}</h3>
      <pre className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
        {visibleContent}
      </pre>
      {isLong ? (
        <button
          type="button"
          aria-expanded={expanded}
          className="mt-2 rounded-lg px-2 py-1 text-sm text-primary hover:bg-accent active:bg-accent/80"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? t("observability.collapse") : t("observability.expand")}
        </button>
      ) : null}
    </section>
  );
}
