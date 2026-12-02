"use client";

/**
 * 会话选择器(纯展示):当前会话触发钮 + 会话清单下拉;会话名缺省回退
 * 未命名前缀标签,运行中会话带活动点;选择经回调上抛,本件不持状态。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

import type { ChatSessionView } from "@/app/api/chat/response";
import { cn } from "cn";

type SessionSelectorProps = {
  sessions: ChatSessionView[];
  selectedSessionId: string | null;
  onSelect: (sessionId: string) => void;
};

export default function SessionSelector({
  sessions,
  selectedSessionId,
  onSelect,
}: SessionSelectorProps) {
  const t = useTranslations("chat");
  const [open, setOpen] = useState(false);
  const selected = sessions.find((item) => item.id === selectedSessionId);
  const label = (session: ChatSessionView) =>
    session.name ?? `${t("selector.unnamed")} ${session.id.slice(0, 8)}`;

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="chat-session-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-transparent px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
      >
        <span className="truncate">
          {selected ? label(selected) : t("selector.empty")}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label={t("selector.label")}
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            data-testid="chat-session-list"
            className="absolute z-20 mt-1 flex max-h-64 w-full flex-col overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg"
          >
            {sessions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted-foreground">
                {t("selector.empty")}
              </li>
            ) : (
              sessions.map((session) => (
                <li key={session.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={session.id === selectedSessionId}
                    onClick={() => {
                      onSelect(session.id);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-accent"
                  >
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        session.isRunning
                          ? "bg-primary"
                          : "bg-muted-foreground/40",
                      )}
                      aria-hidden
                    />
                    <span className="truncate">{label(session)}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </>
      )}
    </div>
  );
}
