import { useState } from "react";

/**
 * 预定义列表区段(草稿):行式清单——区段标题 + 条目行(名称/说明/添加钮)
 * + 行内失败提示 + 空态;全状态陈列页。通用占位文案,脱离业务场景独立成立。
 */

type ItemState = "available" | "added" | "loading" | "failed";

function AddButton({
  state,
  onClick,
}: {
  state: ItemState;
  onClick?: () => void;
}) {
  if (state === "added") {
    return (
      <span
        className="inline-flex h-9 cursor-not-allowed items-center rounded-lg border border-emerald-600/40 bg-emerald-600/10 px-4 text-sm font-medium text-emerald-700 opacity-40 select-none"
        aria-disabled="true"
      >
        已添加
      </span>
    );
  }
  if (state === "loading") {
    return (
      <span
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-4 text-sm text-slate-500 select-none"
        aria-busy="true"
      >
        <svg
          viewBox="0 0 16 16"
          className="h-4 w-4 animate-spin"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="8"
            cy="8"
            r="6"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="2"
          />
          <path
            d="M14 8A6 6 0 0 0 8 2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        添加中
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors hover:border-slate-400 hover:bg-slate-50 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:opacity-40 disabled:cursor-not-allowed"
    >
      添加
    </button>
  );
}

function ItemRow({
  name,
  desc,
  state,
  errorText,
  onAdd,
}: {
  name: string;
  desc: string;
  state: ItemState;
  errorText?: string;
  onAdd?: () => void;
}) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">
            {name}
          </p>
          <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500">
            {desc}
          </p>
        </div>
        <div className="shrink-0">
          <AddButton state={state} onClick={onAdd} />
        </div>
      </div>
      {state === "failed" && errorText ? (
        <p
          role="alert"
          className="mt-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          <svg
            viewBox="0 0 16 16"
            className="h-4 w-4 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8 5v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="11" r="0.9" fill="currentColor" />
          </svg>
          {errorText}
        </p>
      ) : null}
    </li>
  );
}

function Section({
  children,
  title = "预定义列表",
}: {
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-6">
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">
        区段说明占位文本:列出随部署自带的条目,添加后进入上方列表。
      </p>
      <ul className="mt-4 space-y-3">{children}</ul>
    </section>
  );
}

export default function PresetAgentSection() {
  const [clicked, setClicked] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-8 font-sans">
      {/* 交互演示:可点击的活组件 */}
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">交互演示</p>
        <Section>
          <ItemRow
            name="预定义条目一"
            desc="一句话说明占位文本,描述该条目的用途与特征。"
            state="available"
            onAdd={() => setClicked("一")}
          />
          <ItemRow
            name="预定义条目二"
            desc="一句话说明占位文本,描述该条目的用途与特征。"
            state="added"
          />
        </Section>
        {clicked ? (
          <p className="mt-2 text-xs text-slate-400">已触发添加:条目{clicked}</p>
        ) : null}
      </div>

      {/* 状态陈列:添加钮四态 */}
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">添加按钮四态</p>
        <div className="flex flex-wrap items-center gap-6 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-col items-start gap-2">
            <AddButton state="available" />
            <span className="text-xs text-slate-400">默认</span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="inline-flex h-9 items-center rounded-lg border border-slate-400 bg-slate-50 px-4 text-sm font-medium text-slate-700">
              添加
            </span>
            <span className="text-xs text-slate-400">Hover(静态呈现)</span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="inline-flex h-9 items-center rounded-lg border border-slate-400 bg-slate-200 px-4 text-sm font-medium text-slate-800">
              添加
            </span>
            <span className="text-xs text-slate-400">Active(静态呈现)</span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 opacity-40 select-none" aria-disabled="true">
              添加
            </span>
            <span className="text-xs text-slate-400">Disabled(通用禁用)</span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <AddButton state="added" />
            <span className="text-xs text-slate-400">Disabled(已添加)</span>
          </div>
        </div>
      </div>

      {/* 状态陈列:加载态 */}
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">加载态</p>
        <Section title="预定义列表(加载)">
          <ItemRow
            name="预定义条目三"
            desc="请求在途:按钮呈加载中,禁止重复点击。"
            state="loading"
          />
        </Section>
      </div>

      {/* 状态陈列:失败态 */}
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">失败态</p>
        <Section title="预定义列表(失败)">
          <ItemRow
            name="预定义条目四"
            desc="添加失败:行内红字提示,可重试。"
            state="failed"
            errorText="添加失败,请稍后重试(错误提示占位文本)"
          />
        </Section>
      </div>

      {/* 状态陈列:空态 */}
      <div>
        <p className="mb-2 text-sm font-medium text-slate-400">空态</p>
        <Section title="预定义列表(空)">
          <li
            role="status"
            className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-400"
          >
            暂无可添加的预定义条目
          </li>
        </Section>
      </div>
    </div>
  );
}
