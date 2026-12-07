"use client";

/**
 * agent 选择器(纯展示):当前 agent 触发钮 + agent 清单下拉;选择经回调
 * 上抛,本件不持业务状态。下拉形态与已废弃的 SessionSelector 同形。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

import type { ChatAgentView } from "@/app/api/chat/response";

type AgentSelectorProps = {
  agents: ChatAgentView[];
  selectedAgentId: string | null;
  onSelect: (agentId: string) => void;
};

export default function AgentSelector({
  agents,
  selectedAgentId,
  onSelect,
}: AgentSelectorProps) {
  const t = useTranslations("chat");
  const [open, setOpen] = useState(false);
  const selected = agents.find((agent) => agent.id === selectedAgentId);

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="chat-agent-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-transparent px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
      >
        <span className="truncate">
          {selected ? selected.name : t("agent.label")}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label={t("agent.label")}
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            data-testid="chat-agent-list"
            className="absolute z-20 mt-1 flex max-h-64 w-full flex-col overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg"
          >
            {agents.map((agent) => (
              <li key={agent.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={agent.id === selectedAgentId}
                  onClick={() => {
                    onSelect(agent.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center rounded-md px-3 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-accent"
                >
                  <span className="truncate">{agent.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
