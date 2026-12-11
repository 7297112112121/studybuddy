"use client";

/**
 * 角色聊天列表(纯展示):QQ 桌面端用户列表形态——「平台角色/用户角色」
 * 两组恒呈现,首字头像 + 名称,点选即聊;选择经回调上抛,本件不持业务
 * 状态。数据源为后端过滤后的已发布 agent 清单,分组为纯展示派生;用户级
 * 角色由用户角色域(feature/user-role)供给,本期用户角色组恒为空组占位。
 */
import { useState } from "react";
import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

import type { ChatAgentView } from "@/feature/chat/validation";
import type { UserRoleView } from "@/feature/user-role/validation";

type AgentChatListProps = {
  agents: ChatAgentView[];
  /** 用户级角色清单(归属用户);行形与平台角色一致,agentId 即框架
      agent id,点选语义同 onSelect。 */
  userRoles?: UserRoleView[];
  selectedAgentId: string | null;
  /** 呈现未读标记的 agent id(管家行,AXY-30);null/缺省即无标记,
      指向清单外 agent 时同样不呈现。 */
  unreadAgentId?: string | null;
  onSelect: (agentId: string) => void;
};

export default function AgentChatList({
  agents,
  userRoles = [],
  selectedAgentId,
  unreadAgentId = null,
  onSelect,
}: AgentChatListProps) {
  const t = useTranslations("chat");
  // 组折叠开合:默认全部展开,折叠仅收起行区不收组头
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups: {
    id: string;
    label: string;
    items: ChatAgentView[];
    emptyText: string;
  }[] = [
    {
      id: "platform",
      label: t("agent.platformGroup"),
      items: agents,
      emptyText: t("agent.emptyPlatformGroup"),
    },
    {
      id: "user",
      label: t("agent.userGroup"),
      // 用户级角色行:agentId 同为框架 agent id,行形复用既有渲染分支;
      // 清单装载与刷新由 user-role 持有层 loadUserRoles 供给
      items: userRoles.map((role) => ({
        id: role.agentId,
        name: role.name,
        createdAt: role.createdAt,
      })),
      emptyText: t("agent.emptyUserGroup"),
    },
  ];

  // 方向键在行间移动焦点(视觉顺序,跨组连续),Enter/Space 由原生按钮触发
  const handleArrow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "button[data-chat-row]",
      ),
    );
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown"
        ? rows[(index + 1) % rows.length]
        : rows[(index - 1 + rows.length) % rows.length];
    next?.focus();
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      onKeyDown={handleArrow}
    >
      {groups.map((group) => {
        const open = !collapsed[group.id];
        return (
          <section key={group.id}>
            <button
              type="button"
              onClick={() =>
                setCollapsed((state) => ({
                  ...state,
                  [group.id]: !state[group.id],
                }))
              }
              aria-expanded={open}
              className="flex h-8 w-full cursor-pointer items-center gap-1.5 px-3 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronDown
                className={`size-3 shrink-0 transition-transform ${open ? "" : "-rotate-90"}`}
                aria-hidden
              />
              <span className="truncate">{group.label}</span>
              <span className="text-[10px] text-muted-foreground/70">
                ({group.items.length})
              </span>
            </button>
            {open && (
              <div
                role="listbox"
                aria-label={group.label}
                className="px-1.5 pb-1"
              >
                {group.items.length === 0 ? (
                  <p className="flex h-10 items-center px-3 text-xs text-muted-foreground">
                    {group.emptyText}
                  </p>
                ) : (
                  group.items.map((agent) => {
                    const selected = agent.id === selectedAgentId;
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        data-chat-row
                        role="option"
                        aria-selected={selected}
                        onClick={() => onSelect(agent.id)}
                        className={`flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border-l-2 px-3 text-left text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          selected
                            ? "border-primary bg-accent font-medium"
                            : "border-transparent hover:bg-accent active:bg-accent"
                        }`}
                      >
                        <span
                          aria-hidden
                          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-medium text-primary"
                        >
                          {agent.name.slice(0, 1)}
                        </span>
                        <span className="truncate">{agent.name}</span>
                        {agent.id === unreadAgentId && (
                          <span
                            data-testid="chat-unread-dot"
                            aria-hidden
                            className="ml-auto size-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
