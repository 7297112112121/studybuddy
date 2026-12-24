import { useState } from "react";
import type { KeyboardEvent } from "react";

/**
 * 分组头像聊天列表(QQ 桌面端用户列表风格):
 * 可折叠组头(默认展开)+ 全圆首字头像行 + 选中高亮;纯展示件,
 * 选中经回调上抛。通用占位文案,脱离具体业务场景独立成立。
 */

export type AgentChatListItem = {
  id: string;
  name: string;
  disabled?: boolean;
};

export type AgentChatListGroup = {
  id: string;
  label: string;
  items: AgentChatListItem[];
};

type AgentChatListProps = {
  groups: AgentChatListGroup[];
  selectedId?: string | null;
  onSelect?: (itemId: string) => void;
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`size-3 shrink-0 text-[#9A9AB0] transition-transform ${open ? "" : "-rotate-90"}`}
      aria-hidden
    >
      <path
        d="M4 6l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#5B5BD6]/15 text-sm font-medium text-[#5B5BD6]"
    >
      {name.slice(0, 1)}
    </span>
  );
}

const rowBase =
  "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B5BD6]/40";

export function AgentChatList({
  groups,
  selectedId = null,
  onSelect,
}: AgentChatListProps) {
  // 组折叠开合:默认全部展开,折叠仅收起行区不收组头
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // 方向键在行间移动焦点(视觉顺序,跨组连续),Enter/Space 由原生按钮触发
  const handleArrow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const container = event.currentTarget;
    const rows = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button[data-chat-row]"),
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
      className="flex w-full flex-col overflow-y-auto rounded-xl border border-[#EEF0F5] bg-white py-2"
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
              className="flex h-8 w-full items-center gap-1.5 px-3 text-left text-xs font-medium text-[#9A9AB0] transition-colors hover:bg-[#F3F2FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B5BD6]/40"
            >
              <Chevron open={open} />
              <span className="truncate">{group.label}</span>
              <span className="text-[#C2C2CF]">({group.items.length})</span>
            </button>
            {open && (
              <div role="listbox" aria-label={group.label} className="px-1.5 pb-1">
                {group.items.length === 0 ? (
                  <p className="flex h-10 items-center px-3 text-xs text-[#C2C2CF]">
                    暂无内容
                  </p>
                ) : (
                  group.items.map((item) => {
                    const selected = item.id === selectedId;
                    if (item.disabled) {
                      return (
                        <span
                          key={item.id}
                          aria-disabled="true"
                          className={`${rowBase} cursor-not-allowed opacity-40`}
                        >
                          <Avatar name={item.name} />
                          <span className="truncate text-[#1A1A2E]">
                            {item.name}
                          </span>
                        </span>
                      );
                    }
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-chat-row
                        role="option"
                        aria-selected={selected}
                        onClick={() => onSelect?.(item.id)}
                        className={`${rowBase} cursor-pointer ${
                          selected
                            ? "border-l-2 border-[#5B5BD6] bg-[#5B5BD6]/10 font-medium text-[#1A1A2E]"
                            : "border-l-2 border-transparent text-[#1A1A2E] hover:bg-[#F3F2FB] active:bg-[#EBEBF3]"
                        }`}
                      >
                        <Avatar name={item.name} />
                        <span className="truncate">{item.name}</span>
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

/** 通用占位造数:脱离业务场景的分组与成员名。 */
const DEMO_GROUPS: AgentChatListGroup[] = [
  {
    id: "g-demo",
    label: "示例分组",
    items: [
      { id: "i-1", name: "成员甲" },
      { id: "i-2", name: "成员乙" },
      { id: "i-3", name: "成员丙" },
    ],
  },
  {
    id: "g-empty",
    label: "空分组",
    items: [],
  },
];

const STATIC_ROWS: { label: string; node: React.ReactNode }[] = [
  {
    label: "默认",
    node: (
      <span className={rowBase}>
        <Avatar name="成" />
        <span className="truncate text-[#1A1A2E]">成员甲</span>
      </span>
    ),
  },
  {
    label: "悬浮 Hover(叠加 10% 明度遮罩)",
    node: (
      <span className={`${rowBase} bg-[#F3F2FB]`}>
        <Avatar name="成" />
        <span className="truncate text-[#1A1A2E]">成员甲</span>
      </span>
    ),
  },
  {
    label: "选中 Active(主色底 + 左缘描边)",
    node: (
      <span
        className={`${rowBase} border-l-2 border-[#5B5BD6] bg-[#5B5BD6]/10 font-medium`}
      >
        <Avatar name="成" />
        <span className="truncate text-[#1A1A2E]">成员甲</span>
      </span>
    ),
  },
  {
    label: "禁用 Disabled(不透明度 0.4 + not-allowed)",
    node: (
      <span className={`${rowBase} cursor-not-allowed opacity-40`}>
        <Avatar name="成" />
        <span className="truncate text-[#1A1A2E]">成员甲</span>
      </span>
    ),
  },
  {
    label: "键盘聚焦(2px 主色 40% 光环)",
    node: (
      <span className={`${rowBase} ring-2 ring-[#5B5BD6]/40`}>
        <Avatar name="成" />
        <span className="truncate text-[#1A1A2E]">成员甲</span>
      </span>
    ),
  },
  {
    label: "超长名称(单行截断)",
    node: (
      <span className={rowBase}>
        <Avatar name="超" />
        <span className="truncate text-[#1A1A2E]">
          这是一个非常非常长的成员名称用于演示单行截断效果
        </span>
      </span>
    ),
  },
  {
    label: "空组占位(非交互,无悬浮)",
    node: (
      <p className="flex h-10 items-center px-3 text-xs text-[#C2C2CF]">
        暂无内容
      </p>
    ),
  },
];

/** 陈列页:交互演示 + 全状态陈列。 */
export default function AgentChatListShowcase() {
  const [selected, setSelected] = useState<string | null>("i-1");
  return (
    <div className="flex flex-wrap items-start gap-10 p-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">交互演示</h2>
        <div className="w-[280px]">
          <AgentChatList
            groups={DEMO_GROUPS}
            selectedId={selected}
            onSelect={setSelected}
          />
        </div>
        <p className="text-xs text-[#9A9AB0]">
          点击行选中;组头点击折叠/展开(默认展开);↑↓ 方向键移动焦点。
        </p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">状态陈列</h2>
        <div className="flex w-[280px] flex-col gap-4 rounded-xl border border-[#EEF0F5] bg-white p-3">
          {STATIC_ROWS.map((row) => (
            <div key={row.label} className="flex flex-col gap-1">
              {row.node}
              <span className="px-3 text-xs text-[#9A9AB0]">{row.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
