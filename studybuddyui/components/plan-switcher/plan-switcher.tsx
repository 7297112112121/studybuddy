/**
 * 计划切换器草稿:计划视图中名下计划的切换与管理入口(横向胶囊标签条)。
 * 当前计划实底高亮;项 Hover 显现重命名/删除小钮;尾部「+」新建;
 * 重命名=行内输入框(Enter 确认/Esc 取消);删除=二次确认小对话;
 * 含无计划空态与列表加载态。本文件为草稿陈列页。
 */
import { useEffect, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";

/** 主色板(草稿工作区同族色,禁自创)。 */
const PALETTE = {
  primary: "#5B5BD6",
  textMain: "#1A1A2E",
  textSub: "#9A9AB0",
  btnBg: "#F3F2FB",
  btnBgHover: "#E9E8F7",
  btnBgActive: "#DCDBF2",
  danger: "#F53F3F",
  border: "#EEF0F5",
} as const;

/** 小型文字/图标钮(32px S 档):通用反馈三态。 */
function IconButton({
  label,
  children,
  danger = false,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  danger?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-8 cursor-pointer items-center justify-center rounded-full px-2 text-sm font-medium transition-all duration-150 ease-out hover:opacity-80 active:scale-[0.98] active:duration-100"
      style={{ color: danger ? PALETTE.danger : PALETTE.primary }}
    >
      {children}
    </button>
  );
}

/** 计划胶囊项:未选中浅底/选中实底;Hover 显管理钮;编辑中变行内输入框。 */
function PlanPill({
  name,
  selected = false,
  hoverStyle = false,
  activeStyle = false,
  onSelect,
  onDelete,
}: {
  name: string;
  selected?: boolean;
  hoverStyle?: boolean;
  activeStyle?: boolean;
  onSelect?: () => void;
  onDelete?: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);
  if (editing) {
    return (
      <span
        className="inline-flex h-8 items-center gap-1 rounded-lg border px-2"
        style={{ borderColor: PALETTE.primary }}
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setEditing(false);
            if (e.key === "Escape") setEditing(false);
          }}
          aria-label="重命名计划"
          className="h-6 w-32 bg-transparent text-sm outline-none"
          style={{ color: PALETTE.textMain }}
        />
        <IconButton label="确认重命名" onClick={() => setEditing(false)}>
          ✓
        </IconButton>
        <IconButton label="取消重命名" onClick={() => setEditing(false)}>
          ×
        </IconButton>
      </span>
    );
  }
  const bg = selected
    ? PALETTE.primary
    : activeStyle
      ? PALETTE.btnBgActive
      : hoverStyle
        ? PALETTE.btnBgHover
        : PALETTE.btnBg;
  const color = selected ? "#FFFFFF" : PALETTE.primary;
  return (
    <span
      className={`group inline-flex h-8 items-center gap-1 rounded-lg pl-3 ${
        selected ? "" : "pr-1"
      }`}
      style={{ backgroundColor: bg }}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected || undefined}
        onClick={onSelect}
        className="cursor-pointer text-sm font-medium transition-colors duration-150 ease-out"
        style={{ color }}
      >
        {name}
      </button>
      {/* 管理钮:选中常显,未选中 Hover 显现(静态陈列经 hoverStyle 通道呈现) */}
      <span
        className={`inline-flex items-center transition-opacity duration-150 ease-out group-hover:opacity-100 ${
          selected || hoverStyle ? "opacity-100" : "opacity-0"
        }`}
      >
        <IconButton
          label={`重命名${name}`}
          onClick={(e) => {
            e.stopPropagation();
            setDraft(name);
            setEditing(true);
          }}
        >
          <Pencil size={14} strokeWidth={1.5} aria-hidden />
        </IconButton>
        <IconButton
          label={`删除${name}`}
          danger
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.(name);
          }}
        >
          <Trash2 size={14} strokeWidth={1.5} aria-hidden />
        </IconButton>
      </span>
    </span>
  );
}

/** 删除确认小对话(360px,遮罩点击不关闭)。 */
function DeleteConfirmDialog({ planName }: { planName: string }) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="删除计划确认"
      className="w-[360px] rounded-xl border bg-white"
      style={{
        borderColor: PALETTE.border,
        boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
      }}
    >
      <div className="px-6 pt-5">
        <h3 className="text-base font-semibold" style={{ color: PALETTE.textMain }}>
          删除计划
        </h3>
        <p className="mt-2 text-sm" style={{ color: PALETTE.textSub }}>
          确定删除「{planName}」？计划内的日程不会被删除，将回到无计划状态。
        </p>
      </div>
      <div className="flex justify-end gap-3 px-6 py-5">
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center rounded-lg px-4 text-sm font-medium transition-all duration-150 ease-out active:scale-[0.98]"
          style={{ backgroundColor: PALETTE.btnBg, color: PALETTE.primary }}
        >
          取消
        </button>
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center rounded-lg px-4 text-sm font-medium text-white transition-all duration-150 ease-out active:scale-[0.98]"
          style={{ backgroundColor: PALETTE.danger }}
        >
          删除
        </button>
      </div>
    </div>
  );
}

/** 计划切换器本体(48px 横向条,计划多横向滚动)。 */
function PlanSwitcherBar({
  children,
  onCreate,
  createHover = false,
}: {
  children: React.ReactNode;
  onCreate?: () => void;
  createHover?: boolean;
}) {
  return (
    <div className="flex h-12 items-center gap-2 overflow-x-auto">
      <div className="flex items-center gap-2">{children}</div>
      <button
        type="button"
        aria-label="新建计划"
        onClick={onCreate}
        className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] active:duration-100`}
        style={{
          backgroundColor: createHover ? PALETTE.btnBgHover : PALETTE.btnBg,
          color: PALETTE.primary,
        }}
      >
        ＋ 新建
      </button>
    </div>
  );
}

/** 草稿陈列页:交互演示 + 全状态陈列组。 */
export default function PlanSwitcherShowcase() {
  const [plans, setPlans] = useState(["计划一", "计划二", "计划三"]);
  const [current, setCurrent] = useState("计划二");
  const [demoDelete, setDemoDelete] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-8 bg-white p-6">
      {/* 交互演示:切换/重命名/删除确认全链路 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          交互演示（点项切换 · Hover 显管理钮 · 行内重命名 · 删除确认）
        </h2>
        <PlanSwitcherBar onCreate={() => setPlans([...plans, `计划${plans.length + 1}`])}>
          {plans.map((p) => (
            <PlanPill
              key={p}
              name={p}
              selected={p === current}
              onSelect={() => setCurrent(p)}
              onDelete={(name) => setDemoDelete(name)}
            />
          ))}
        </PlanSwitcherBar>
        {demoDelete && (
          <div className="mt-4">
            <DeleteConfirmDialog planName={demoDelete} />
          </div>
        )}
      </section>

      {/* 计划项状态陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          计划项（默认 / Hover 显管理钮 / Active / 选中 / 选中 Hover）
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <PlanPill name="计划一" />
          <PlanPill name="计划一" hoverStyle />
          <PlanPill name="计划一" activeStyle />
          <PlanPill name="计划二" selected />
          <PlanPill name="计划二" selected hoverStyle />
        </div>
      </section>

      {/* 空态与加载态 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          空态（无计划引导）/ 加载态
        </h2>
        <div className="flex flex-col gap-4">
          <PlanSwitcherBar>
            <span className="text-sm" style={{ color: PALETTE.textSub }}>
              还没有计划
            </span>
            <button
              type="button"
              className="inline-flex h-8 cursor-pointer items-center rounded-lg px-4 text-sm font-medium text-white transition-all duration-150 ease-out active:scale-[0.98]"
              style={{ backgroundColor: PALETTE.primary }}
            >
              创建第一个计划
            </button>
          </PlanSwitcherBar>
          <PlanSwitcherBar>
            <span className="text-sm" style={{ color: PALETTE.textSub }}>
              正在加载计划
            </span>
          </PlanSwitcherBar>
        </div>
      </section>

      {/* 删除确认对话陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          删除确认对话（警示文案明确日程不删、回到无计划状态）
        </h2>
        <DeleteConfirmDialog planName="计划二" />
      </section>
    </div>
  );
}
