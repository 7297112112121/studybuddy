/**
 * 练习题目卡草稿(AXY-45 客观题练习,方案 A 两段式)。
 * 作答卡(题干+选项/对错切换+提交)与判定反馈卡上下堆叠;陈列区
 * 并排呈现全部状态,顶部为可交互演示。通用占位文案,不绑定业务。
 */
import { useState } from "react";

type OptionState =
  | "default"
  | "hover"
  | "active"
  | "selected"
  | "correct"
  | "wrong"
  | "disabled";

const optionStateClass: Record<OptionState, string> = {
  default: "border-[#2E2E4A] bg-[#1C1C30] text-[#C8C8DC]",
  // Hover:主色明度降低 8%(以叠加 10% 白遮罩等效表达)
  hover: "border-[#5B5BD6] bg-[#26263E] text-white",
  // Active:叠加 15% 黑遮罩
  active: "border-[#5B5BD6] bg-[#16162A] text-white",
  selected: "border-2 border-[#5B5BD6] bg-[#2A2A46] text-white font-medium",
  correct: "border-2 border-[#00B42A] bg-[#12241A] text-[#7BE39B]",
  wrong: "border-2 border-[#F53F3F] bg-[#2A1418] text-[#F08A8A]",
  disabled: "border-[#2E2E4A] bg-[#1C1C30] text-[#C8C8DC] opacity-40 cursor-not-allowed",
};

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden="true">
      <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CrossIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden="true">
      <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** 选项行:default 交互态带真实 hover/active 伪类,其余状态静态陈列。 */
function OptionRow({
  label,
  state,
  mark,
}: {
  label: string;
  state: OptionState;
  mark?: "correct" | "wrong";
}) {
  const interactive = state === "default";
  return (
    <div
      className={`flex h-10 items-center gap-2 rounded-lg border px-4 text-sm transition-all duration-150 ease-out ${optionStateClass[interactive ? "default" : state]} ${
        interactive
          ? "cursor-pointer hover:bg-[#26263E] hover:text-white active:scale-[0.98] active:bg-[#16162A]"
          : ""
      }`}
      aria-disabled={state === "disabled" || undefined}
    >
      <span className="flex-1">{label}</span>
      {mark === "correct" && <CheckIcon className="h-4 w-4 text-[#00B42A]" />}
      {mark === "wrong" && <CrossIcon className="h-4 w-4 text-[#F53F3F]" />}
    </div>
  );
}

/** 判断题对错切换:两个等宽大按钮。 */
function TrueFalseSwitch({ selected }: { selected: "对" | "错" | null }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(["对", "错"] as const).map((v) => (
        <button
          key={v}
          type="button"
          className={`h-12 rounded-lg border text-base transition-all duration-150 ease-out active:scale-[0.98] ${
            selected === v
              ? "border-2 border-[#5B5BD6] bg-[#2A2A46] font-medium text-white"
              : "border-[#2E2E4A] bg-[#1C1C30] text-[#C8C8DC] hover:bg-[#26263E] hover:text-white active:bg-[#16162A]"
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

/** 主提交按钮:未选择时禁用;提交中禁点。 */
function SubmitButton({ loading, disabled }: { loading?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`flex h-12 items-center justify-center gap-2 rounded-lg bg-[#5B5BD6] px-6 text-sm font-medium text-white transition-all duration-100 ease-out active:scale-[0.97] ${
        disabled || loading ? "cursor-not-allowed opacity-40" : "hover:bg-[#4C4CC4]"
      }`}
    >
      {loading && (
        <svg viewBox="0 0 16 16" className="h-4 w-4 animate-spin" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8A6 6 0 0 0 8 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
      提交作答
    </button>
  );
}

/** 判定反馈卡:正确 / 错误 / 重试提示三态;出现动画按布局规格。 */
function FeedbackCard({
  kind,
  answerText,
}: {
  kind: "correct" | "wrong" | "retry";
  answerText: string;
}) {
  const tone =
    kind === "correct"
      ? "border-[#00B42A] bg-[#12241A] text-[#7BE39B]"
      : kind === "wrong"
        ? "border-[#F53F3F] bg-[#2A1418] text-[#F08A8A]"
        : "border-[#FF7D00] bg-[#2A1F14] text-[#E8A96B]";
  return (
    <div
      className={`flex min-h-16 items-center gap-3 rounded-xl border px-6 py-4 ${tone}`}
      role="status"
    >
      {kind === "correct" && <CheckIcon className="h-5 w-5 shrink-0" />}
      {kind === "wrong" && <CrossIcon className="h-5 w-5 shrink-0" />}
      {kind === "retry" && (
        <svg viewBox="0 0 16 16" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path d="M8 2A6 6 0 1 1 2.5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M2 1v4h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <div className="text-sm leading-6">
        <span className="font-semibold">
          {kind === "correct" ? "回答正确" : kind === "wrong" ? "回答错误" : "判定未返回,请重试"}
        </span>
        {kind !== "retry" && <span className="mx-2 opacity-60">|</span>}
        {kind !== "retry" && <span>正确答案:{answerText}</span>}
      </div>
    </div>
  );
}

/** 交互演示:选择题(可选可提交,提交后出反馈)。 */
function InteractiveChoiceDemo() {
  const [selected, setSelected] = useState<number | null>(null);
  const [phase, setPhase] = useState<"answering" | "submitting" | "judged">("answering");
  const options = ["选项占位 A", "选项占位 B", "选项占位 C", "选项占位 D"];

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#2E2E4A] bg-[#15152A] p-6 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
      <p className="text-base font-semibold text-white">
        题干占位文本:以下哪一项描述了本题的正确概念?
      </p>
      <div className="flex flex-col gap-2">
        {options.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={phase !== "answering"}
            onClick={() => setSelected(i)}
            className={`flex h-10 items-center gap-2 rounded-lg border px-4 text-left text-sm transition-all duration-150 ease-out active:scale-[0.98] ${
              selected === i
                ? "border-2 border-[#5B5BD6] bg-[#2A2A46] font-medium text-white"
                : "border-[#2E2E4A] bg-[#1C1C30] text-[#C8C8DC] hover:bg-[#26263E] hover:text-white active:bg-[#16162A]"
            } ${phase !== "answering" ? "cursor-not-allowed" : "cursor-pointer"}`}
          >
            {label}
            {selected === i && phase === "judged" && (
              <CrossIcon className="h-4 w-4 text-[#F53F3F]" />
            )}
          </button>
        ))}
      </div>
      <SubmitButton
        loading={phase === "submitting"}
        disabled={selected === null || phase === "judged"}
      />
      {phase === "judged" && selected !== null && (
        <FeedbackCard
          kind={selected === 1 ? "correct" : "wrong"}
          answerText="选项占位 B"
        />
      )}
      {phase === "answering" && (
        <button
          type="button"
          className="self-end text-xs text-[#9A9AB0] underline"
          onClick={() => {
            if (selected === null) return;
            setPhase("submitting");
            window.setTimeout(() => setPhase("judged"), 600);
          }}
        >
          (演示:选中后点此模拟提交判定)
        </button>
      )}
    </div>
  );
}

function StateGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9A9AB0]">{title}</h3>
      {children}
    </section>
  );
}

/** 全状态陈列 + 交互演示。 */
export default function PracticeQuestionCard() {
  return (
    <div className="min-h-screen bg-[#0E0E1C] p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <StateGroup title="交互演示(选择题:选择 → 模拟提交 → 判定反馈)">
          <InteractiveChoiceDemo />
        </StateGroup>

        <div className="grid grid-cols-2 gap-8">
          <StateGroup title="选择题 · 默认(未选)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <p className="text-base font-semibold text-white">题干占位文本(默认态)</p>
              <OptionRow label="选项占位 A" state="default" />
              <OptionRow label="选项占位 B" state="default" />
              <SubmitButton disabled />
            </div>
          </StateGroup>

          <StateGroup title="选择题 · 悬浮 Hover(静态呈现)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <OptionRow label="选项占位 A" state="hover" />
              <OptionRow label="选项占位 B" state="default" />
            </div>
          </StateGroup>

          <StateGroup title="选择题 · 按压 Active(静态呈现)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <OptionRow label="选项占位 A" state="active" />
            </div>
          </StateGroup>

          <StateGroup title="选择题 · 选中(未判定)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <OptionRow label="选项占位 A" state="default" />
              <OptionRow label="选项占位 B" state="selected" />
              <SubmitButton />
            </div>
          </StateGroup>

          <StateGroup title="判断题 · 未选 / 已选「对」">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <TrueFalseSwitch selected={null} />
              <TrueFalseSwitch selected="对" />
            </div>
          </StateGroup>

          <StateGroup title="已判定 · 正确(选择)">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <div className="flex flex-col gap-2">
                <OptionRow label="选项占位 A" state="correct" mark="correct" />
                <OptionRow label="选项占位 B(所选)" state="wrong" mark="wrong" />
              </div>
              <FeedbackCard kind="correct" answerText="选项占位 A" />
            </div>
          </StateGroup>

          <StateGroup title="已判定 · 错误(判断题)">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <TrueFalseSwitch selected="错" />
              <FeedbackCard kind="wrong" answerText="对" />
            </div>
          </StateGroup>

          <StateGroup title="判定失败 · 重试提示">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <OptionRow label="选项占位 B(所选保留)" state="selected" />
              <FeedbackCard kind="retry" answerText="" />
              <SubmitButton />
            </div>
          </StateGroup>

          <StateGroup title="禁用 Disabled(锁定态)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <OptionRow label="选项占位 A" state="disabled" />
              <OptionRow label="选项占位 B" state="disabled" />
              <SubmitButton disabled />
            </div>
          </StateGroup>
        </div>
      </div>
    </div>
  );
}
