/**
 * 计划条目卡草稿:计划线性视图成员日程条目卡(三段纵列:信息行/标题行/操作行)。
 * 纯展示卡(无点击行为,无查看详情),操作仅有「移出计划」;
 * 时间可空——无时间形态以「未定时间」徽标文字呈现(状态不只靠颜色)。
 * 本文件为草稿陈列页:交互演示卡 + 全状态陈列组。
 */
import { useState } from "react";

/** 主色板(草稿工作区同族色,禁自创):主色/文字、次按钮底、边框。 */
const PALETTE = {
  primary: "#5B5BD6",
  textMain: "#1A1A2E",
  textSub: "#9A9AB0",
  textDisabled: "#C2C3D2",
  btnBg: "#F3F2FB",
  btnBgHover: "#E9E8F7",
  btnBgActive: "#DCDBF2",
  badgeMutedBg: "#F4F4F8",
  border: "#EEF0F5",
} as const;

/** 纯 CSS 加载圈(自包含,不引外部图标)。 */
function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

/** 移出按钮:次按钮语义,五态(默认/Hover/Active/禁用/加载)经伪类与属性实现。 */
function RemoveButton({
  disabled = false,
  loading = false,
  hoverStyle = false,
  activeStyle = false,
  onClick,
}: {
  disabled?: boolean;
  loading?: boolean;
  /** 陈列用:静态呈现 Hover/Active 视觉(伪类同时真实生效)。 */
  hoverStyle?: boolean;
  activeStyle?: boolean;
  onClick?: () => void;
}) {
  const stateBg = loading
    ? PALETTE.btnBg
    : activeStyle
      ? PALETTE.btnBgActive
      : hoverStyle
        ? PALETTE.btnBgHover
        : PALETTE.btnBg;
  const isDisabled = disabled || loading;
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
      style={{ backgroundColor: stateBg, color: PALETTE.primary }}
    >
      {loading ? (
        <>
          <Spinner />
          移出中
        </>
      ) : (
        "移出计划"
      )}
    </button>
  );
}

/** 计划条目卡本体(320px 三段纵列)。演示数据经 props 注入,不写死业务文案。 */
function PlanEntryCard({
  date,
  time,
  title,
  cardDisabled = false,
  removeLoading = false,
  onRemove,
}: {
  date: string;
  /** "HH:MM–HH:MM" 或 null(未定时间)。 */
  time: string | null;
  title: string;
  cardDisabled?: boolean;
  removeLoading?: boolean;
  onRemove?: () => void;
}) {
  return (
    <article
      aria-disabled={cardDisabled || undefined}
      className={`w-80 rounded-xl border bg-white p-6 ${
        cardDisabled ? "cursor-not-allowed opacity-40" : ""
      }`}
      style={{
        borderColor: PALETTE.border,
        boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
      }}
    >
      {/* 信息行:日期居左 + 时间徽标居右(可空时间为弱化徽标) */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm" style={{ color: PALETTE.textSub }}>
          {date}
        </span>
        <span
          className="rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={
            time
              ? { backgroundColor: PALETTE.btnBg, color: PALETTE.primary }
              : { backgroundColor: PALETTE.badgeMutedBg, color: PALETTE.textSub }
          }
        >
          {time ?? "未定时间"}
        </span>
      </div>
      {/* 标题行:最多两行,超出省略截断 */}
      <h3
        className="mt-2 line-clamp-2 text-base font-semibold"
        style={{ color: cardDisabled ? PALETTE.textDisabled : PALETTE.textMain }}
      >
        {title}
      </h3>
      {/* 操作行:仅一个次按钮(移出) */}
      <div className="mt-4">
        <RemoveButton disabled={cardDisabled} loading={removeLoading} onClick={onRemove} />
      </div>
    </article>
  );
}

/** 草稿陈列页:交互演示卡 + 状态陈列组(组名文字标注,缺一不可)。 */
export default function PlanEntryCardShowcase() {
  const [demoLoading, setDemoLoading] = useState(false);
  /** 演示:点击移出 → Loading 2s 复位(仅陈列页逻辑,非组件逻辑)。 */
  const demoRemove = () => {
    if (demoLoading) return;
    setDemoLoading(true);
    window.setTimeout(() => setDemoLoading(false), 2000);
  };
  return (
    <div className="flex flex-col gap-8 bg-white p-6">
      {/* 交互演示:按钮可真实点击,Loading 2s 后复位 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          交互演示（点击「移出计划」体验按压与加载，2 秒后自动复位）
        </h2>
        <div className="flex flex-wrap gap-6">
          <PlanEntryCard
            date="2026-12-14"
            time="09:30–10:30"
            title="章节习题第一轮"
            removeLoading={demoLoading}
            onRemove={demoRemove}
          />
          <PlanEntryCard date="2026-12-15" time={null} title="未定时间条目演示" />
        </div>
      </section>

      {/* 卡片形态陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          卡片形态（默认 / 未定时间 / 长标题截断 / 整卡禁用）
        </h2>
        <div className="flex flex-wrap items-start gap-6">
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              默认（有时间）
            </p>
            <PlanEntryCard date="2026-12-14" time="09:30–10:30" title="章节习题第一轮" />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              未定时间
            </p>
            <PlanEntryCard date="2026-12-15" time={null} title="未定时间条目演示" />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              长标题截断（两行省略）
            </p>
            <PlanEntryCard
              date="2026-12-16"
              time="14:00–15:30"
              title="这是一个非常非常非常长的标题演示文案用于验证两行截断省略号行为是否正确超长内容继续延长"
            />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              整卡禁用（Disabled）
            </p>
            <PlanEntryCard
              date="2026-12-17"
              time="08:00–09:00"
              title="禁用态条目演示"
              cardDisabled
            />
          </div>
        </div>
      </section>

      {/* 移出按钮状态陈列 */}
      <section>
        <h2 className="mb-4 text-sm font-semibold" style={{ color: PALETTE.textMain }}>
          移出按钮（默认 / Hover / Active / Disabled / 加载）
        </h2>
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              默认
            </p>
            <RemoveButton />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              Hover（静态呈现）
            </p>
            <RemoveButton hoverStyle />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              Active（静态呈现）
            </p>
            <RemoveButton activeStyle />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              Disabled
            </p>
            <RemoveButton disabled />
          </div>
          <div>
            <p className="mb-2 text-xs" style={{ color: PALETTE.textSub }}>
              加载
            </p>
            <RemoveButton loading />
          </div>
        </div>
      </section>
    </div>
  );
}
