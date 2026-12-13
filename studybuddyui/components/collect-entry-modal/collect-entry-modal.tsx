/**
 * 收纳日程弹层草稿:居中模态弹窗(标题栏/候选列表/操作栏),把日历上
 * 无计划状态的日程收纳进当前计划——行式单选、确认收纳、空候选提示。
 * 遮罩点击不关闭(选择中防误触),关闭仅经取消/关闭钮;长列表内部滚动。
 * 本文件为草稿陈列页:交互演示(盒内遮罩) + 全状态陈列组。
 */
import { useState } from "react";

/** 主色板(草稿工作区同族色,禁自创)。 */
const PALETTE = {
  primary: "#5B5BD6",
  primaryHover: "#5151C9",
  textMain: "#1A1A2E",
  textSub: "#9A9AB0",
  textDisabled: "#C2C3D2",
  btnBg: "#F3F2FB",
  btnBgHover: "#E9E8F7",
  btnBgActive: "#DCDBF2",
  rowHover: "#F7F7FA",
  rowSelected: "#F3F2FB",
  badgeMutedBg: "#F4F4F8",
  border: "#EEF0F5",
} as const;

/** 纯 CSS 加载圈(自包含)。 */
function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}

/** 候选日程行:单选行式,状态经 props 静态陈列 + 伪类真实生效。 */
function EntryRow({
  date,
  time,
  title,
  selected = false,
  hoverStyle = false,
  activeStyle = false,
  onClick,
}: {
  date: string;
  time: string | null;
  title: string;
  selected?: boolean;
  hoverStyle?: boolean;
  activeStyle?: boolean;
  onClick?: () => void;
}) {
  const bg = selected
    ? PALETTE.rowSelected
    : activeStyle
      ? PALETTE.btnBgActive
      : hoverStyle
        ? PALETTE.rowHover
        : "transparent";
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected || undefined}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left transition-colors duration-150 ease-out`}
      style={{ backgroundColor: bg }}
      onMouseEnter={(e) => {
        if (!selected) e.currentTarget.style.backgroundColor = PALETTE.rowHover;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = bg;
      }}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className="shrink-0 text-sm"
          style={{ color: PALETTE.textSub, width: 84 }}
        >
          {date}
        </span>
        <span
          className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={
            time
              ? { backgroundColor: PALETTE.btnBg, color: PALETTE.primary }
              : { backgroundColor: PALETTE.badgeMutedBg, color: PALETTE.textSub }
          }
        >
          {time ?? "未定时间"}
        </span>
        <span
          className="truncate text-sm font-medium"
          style={{ color: PALETTE.textMain }}
        >
          {title}
        </span>
      </span>
      {/* 选中标记:对勾文字呈现,不只靠颜色 */}
      <span
        className="shrink-0 text-sm font-semibold"
        style={{ color: PALETTE.primary, visibility: selected ? "visible" : "hidden" }}
      >
        ✓
      </span>
    </button>
  );
}

/** 主按钮(收纳)与次按钮(取消):默认/Hover/Active/Disabled/加载。 */
function ActionButton({
  kind,
  disabled = false,
  loading = false,
  hoverStyle = false,
  activeStyle = false,
  onClick,
}: {
  kind: "primary" | "secondary";
  disabled?: boolean;
  loading?: boolean;
  hoverStyle?: boolean;
  activeStyle?: boolean;
  onClick?: () => void;
}) {
  const isDisabled = disabled || loading;
  const bg = loading
    ? kind === "primary"
      ? PALETTE.primary
      : PALETTE.btnBg
    : activeStyle
      ? kind === "primary"
        ? PALETTE.btnBgActive
        : PALETTE.btnBgActive
      : hoverStyle
        ? kind === "primary"
          ? PALETTE.primaryHover
          : PALETTE.btnBgHover
        : kind === "primary"
          ? PALETTE.primary
          : PALETTE.btnBg;
  const color = kind === "primary" ? "#FFFFFF" : PALETTE.primary;
  const label = loading ? "收纳中" : kind === "primary" ? "收纳" : "取消";
  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-disabled={disabled || undefined}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-all duration-150 ease-out active:scale-[0.98] active:duration-100 ${
        isDisabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"
      }`}
      style={{ backgroundColor: bg, color }}
    >
      {loading ? (
        <>
          <Spinner />
          {label}
        </>
      ) : (
        label
      )}
    </button>
  );
}

/** 弹窗容器(600px,三段:标题栏/内容区/操作栏)。children 为列表区内容。 */
function ModalShell({
  children,
  selected = false,
  footer,
}: {
  children: React.ReactNode;
  selected?: boolean;
  footer?: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={selected ? "收纳日程（选中态演示）" : "收纳日程"}
      className="w-[600px] rounded-xl border bg-white"
      style={{
        borderColor: PALETTE.border,
        boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
      }}
    >
      {/* 标题栏:标题 + 关闭按钮 */}
      <div
        className="flex items-center justify-between border-b px-6 py-4"
        style={{ borderColor: PALETTE.border }}
      >
        <span className="text-base font-semibold" style={{ color: PALETTE.textMain }}>
          收纳日程
        </span>
        <button
          type="button"
          aria-label="关闭"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm transition-colors duration-150 ease-out hover:bg-[#F3F2FB]"
          style={{ color: PALETTE.textSub }}
        >
          ×
        </button>
      </div>
      {/* 内容区:候选列表,超长内部滚动 */}
      <div className="max-h-96 overflow-y-auto px-4 py-3">{children}</div>
      {/* 操作栏:次按钮居左、主按钮居右 */}
      <div
        className="flex items-center justify-between border-t px-6 py-4"
        style={{ borderColor: PALETTE.border }}
      >
        {footer ?? (
          <>
            <ActionButton kind="secondary" />
            <ActionButton kind="primary" disabled={!selected} />
          </>
        )}
      </div>
    </div>
  );
}

/** 候选行演示数据(通用占位,经 props 注入)。 */
const DEMO_ROWS = [
  { date: "2026-12-14", time: "09:30–10:30" as string | null, title: "章节习题第一轮" },
  { date: "2026-12-15", time: null, title: "未定时间条目演示" },
  { date: "2026-12-16", time: "14:00–15:30" as string | null, title: "错题整理" },
  { date: "2026-12-18", time: "19:00–20:00" as string | null, title: "复盘与笔记" },
];

/** 草稿陈列页:交互演示 + 全状态陈列组。 */
export default function CollectEntryModalShowcase() {
  const [demoSelected, setDemoSelected] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const demoCollect = () => {
    if (!demoSelected || demoLoading) return;
    setDemoLoading(true);
    window.setTimeout(() => setDemoLoading(false), 2000);
  };
  return (
    <div className="flex flex-col gap-8 bg-white p-6">
      {/* 交互演示:盒内遮罩 + 弹窗,行可点选、按钮可点击 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          交互演示（点行选中 → 收纳体验提交加载，2 秒复位；遮罩不关闭）
        </h2>
        <div
          className="relative flex h-[480px] items-center justify-center rounded-xl"
          style={{ backgroundColor: "#E5E5EA" }}
        >
          {/* 遮罩(静态 0.5 呈现) */}
          <div className="absolute inset-0 bg-black/50" />
          <ModalShell selected={demoSelected !== null} footer={
            <>
              <ActionButton kind="secondary" />
              <ActionButton
                kind="primary"
                disabled={demoSelected === null}
                loading={demoLoading}
                onClick={demoCollect}
              />
            </>
          }>
            <div className="flex flex-col gap-1">
              {DEMO_ROWS.map((r) => (
                <EntryRow
                  key={r.date}
                  {...r}
                  selected={demoSelected === r.date}
                  onClick={() => setDemoSelected(r.date)}
                />
              ))}
            </div>
          </ModalShell>
        </div>
      </section>

      {/* 候选行状态陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          候选行（默认 / Hover / Active / 选中）
        </h2>
        <div className="flex flex-col gap-1">
          <EntryRow date="2026-12-14" time="09:30–10:30" title="章节习题第一轮" />
          <EntryRow date="2026-12-15" time={null} title="未定时间条目演示" hoverStyle />
          <EntryRow date="2026-12-16" time="14:00–15:30" title="错题整理" activeStyle />
          <EntryRow date="2026-12-18" time="19:00–20:00" title="复盘与笔记" selected />
        </div>
      </section>

      {/* 弹窗扩展态陈列:空候选 / 候选加载中 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          弹窗扩展态（空候选 / 候选加载中）
        </h2>
        <div className="flex flex-wrap items-start gap-6">
          <ModalShell>
            <div className="flex h-32 items-center justify-center text-sm" style={{ color: PALETTE.textSub }}>
              没有可收纳的日程
            </div>
          </ModalShell>
          <ModalShell>
            <div className="flex h-32 items-center justify-center gap-2 text-sm" style={{ color: PALETTE.textSub }}>
              <Spinner /> 正在加载日程
            </div>
          </ModalShell>
        </div>
      </section>

      {/* 操作按钮状态陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          操作按钮（取消次按钮 / 收纳主按钮：默认·Hover·Active·Disabled·加载）
        </h2>
        <div className="flex flex-wrap items-center gap-6">
          <ActionButton kind="secondary" />
          <ActionButton kind="secondary" hoverStyle />
          <ActionButton kind="secondary" activeStyle />
          <ActionButton kind="primary" />
          <ActionButton kind="primary" hoverStyle />
          <ActionButton kind="primary" activeStyle />
          <ActionButton kind="primary" disabled />
          <ActionButton kind="primary" loading />
        </div>
      </section>
    </div>
  );
}
