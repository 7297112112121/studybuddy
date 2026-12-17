/**
 * 练习题目卡草稿·主观题(AXY-46 简答题批改,practice-question-card 升级副本)。
 * 作答卡三题型变体(选择/判断/简答),简答作答区为多行文本+字数提示;
 * 判定反馈卡扩展批改形:三值判定徽标 + 逐点点评列表。陈列区并排呈现
 * 全部状态,顶部为可交互演示。通用占位文案,不绑定业务。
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

/** 未答全徽标:半填充圆(部分达成),颜色走警告态。 */
function PartialIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" />
      <path d="M8 4.5V8l2.5 1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8A6 6 0 0 0 8 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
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

/** 简答作答区:多行文本 + 右下字数提示;聚焦边框高亮(输入框策略),
 *  锁定态整体禁用;字数上限经 props 传入,不写死业务值。 */
function AnswerTextarea({
  value,
  onChange,
  maxLength = 1000,
  disabled = false,
  focused = false,
  placeholder = "输入你的作答…",
}: {
  value: string;
  onChange?: (next: string) => void;
  maxLength?: number;
  disabled?: boolean;
  focused?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <textarea
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        readOnly={!onChange}
        placeholder={placeholder}
        aria-label="作答区"
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        className={`min-h-32 w-full resize-y rounded-lg border bg-[#1C1C30] px-4 py-3 text-sm leading-6 text-[#C8C8DC] transition-all duration-150 ease-out placeholder:text-[#6E6E88] ${
          focused && !disabled
            ? "border-[#5B5BD6] outline-none"
            : "border-[#2E2E4A] focus:border-[#5B5BD6] focus:outline-none"
        } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
      />
      <span className="self-end text-xs text-[#9A9AB0]">
        {value.length}/{maxLength}
      </span>
    </div>
  );
}

/** 主提交按钮:文案按题型传入;无作答时禁用;提交中禁点。 */
function SubmitButton({
  loading,
  disabled,
  label = "提交作答",
}: {
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`flex h-12 items-center justify-center gap-2 rounded-lg bg-[#5B5BD6] px-6 text-sm font-medium text-white transition-all duration-100 ease-out active:scale-[0.97] ${
        disabled || loading ? "cursor-not-allowed opacity-40" : "hover:bg-[#4C4CC4]"
      }`}
    >
      {loading && <SpinnerIcon className="h-4 w-4 animate-spin" />}
      {label}
    </button>
  );
}

/** 批改等待占位卡:作答保留,回执未到前的过渡态(淡入呈现)。 */
function PendingCard() {
  return (
    <div
      className="flex min-h-16 items-center gap-3 rounded-xl border border-[#2E2E4A] bg-[#1C1C30] px-6 py-4 text-[#9A9AB0]"
      role="status"
    >
      <SpinnerIcon className="h-5 w-5 shrink-0 animate-spin" />
      <span className="text-sm leading-6">批改中,请稍候…</span>
    </div>
  );
}

/** 逐点点评行:答上(绿勾)/未答上(红叉)+ 要点文本 + 点评文本。 */
function PointReviewRow({
  answered,
  pointText,
  comment,
}: {
  answered: boolean;
  pointText: string;
  comment: string;
}) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-[#2E2E4A] bg-[#15152A] px-4 py-2 text-sm leading-6">
      {answered ? (
        <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-[#00B42A]" />
      ) : (
        <CrossIcon className="mt-1 h-4 w-4 shrink-0 text-[#F53F3F]" />
      )}
      <span className={answered ? "text-[#7BE39B]" : "text-[#C8C8DC]"}>{pointText}</span>
      <span className="flex-1 text-[#9A9AB0]">{comment}</span>
    </div>
  );
}

/** 判定反馈卡:客观对错形(correct/wrong/retry)+ 主观批改形
 *  (grading:三值判定徽标 + 逐点点评列表)。出现动画沿用基底。 */
function FeedbackCard({
  kind,
  answerText,
  points,
}: {
  kind: "correct" | "wrong" | "retry" | "grading";
  answerText: string;
  points?: { answered: boolean; pointText: string; comment: string }[];
}) {
  const tone =
    kind === "correct"
      ? "border-[#00B42A] bg-[#12241A] text-[#7BE39B]"
      : kind === "wrong"
        ? "border-[#F53F3F] bg-[#2A1418] text-[#F08A8A]"
        : kind === "grading"
          ? "border-[#FF7D00] bg-[#2A1F14] text-[#E8A96B]"
          : "border-[#FF7D00] bg-[#2A1F14] text-[#E8A96B]";
  const verdict =
    kind === "correct"
      ? "回答正确"
      : kind === "wrong"
        ? "回答错误"
        : kind === "grading"
          ? "回答未答全"
          : "批改未返回,请重试";
  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border px-6 py-4 ${tone}`}
      role="status"
    >
      <div className="flex items-center gap-3">
        {kind === "correct" && <CheckIcon className="h-5 w-5 shrink-0" />}
        {kind === "wrong" && <CrossIcon className="h-5 w-5 shrink-0" />}
        {kind === "grading" && <PartialIcon className="h-5 w-5 shrink-0" />}
        {kind === "retry" && (
          <svg viewBox="0 0 16 16" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
            <path d="M8 2A6 6 0 1 1 2.5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M2 1v4h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <div className="text-sm leading-6">
          <span className="font-semibold">{verdict}</span>
          {(kind === "correct" || kind === "wrong") && (
            <>
              <span className="mx-2 opacity-60">|</span>
              <span>正确答案:{answerText}</span>
            </>
          )}
        </div>
      </div>
      {kind === "grading" && points && points.length > 0 && (
        <div className="flex flex-col gap-2">
          {points.map((point) => (
            <PointReviewRow key={point.pointText} {...point} />
          ))}
        </div>
      )}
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

/** 交互演示:简答题(输入 → 模拟提交批改 → 等待占位 → 批改回执)。 */
function InteractiveSubjectiveDemo() {
  const [answer, setAnswer] = useState("要点占位 1 的相关作答内容。");
  const [phase, setPhase] = useState<"answering" | "grading" | "graded">("answering");
  const points = [
    { answered: true, pointText: "要点占位 1", comment: "已答上,表述清晰。" },
    { answered: false, pointText: "要点占位 2", comment: "未答上,补充要点占位 2 的相关内容。" },
    { answered: false, pointText: "要点占位 3", comment: "未答上,作答未涉及该要点。" },
  ];

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#2E2E4A] bg-[#15152A] p-6 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
      <p className="text-base font-semibold text-white">
        题干占位文本:请简述本题考查的核心概念及其要点。
      </p>
      <AnswerTextarea
        value={answer}
        onChange={phase === "answering" ? setAnswer : undefined}
        disabled={phase !== "answering"}
        maxLength={1000}
      />
      <SubmitButton
        label="提交批改"
        loading={phase === "grading"}
        disabled={answer.trim().length === 0 || phase === "graded"}
      />
      {phase === "grading" && <PendingCard />}
      {phase === "graded" && <FeedbackCard kind="grading" answerText="" points={points} />}
      {phase === "answering" && (
        <button
          type="button"
          className="self-end text-xs text-[#9A9AB0] underline"
          onClick={() => {
            if (answer.trim().length === 0) return;
            setPhase("grading");
            window.setTimeout(() => setPhase("graded"), 900);
          }}
        >
          (演示:输入后点此模拟提交批改)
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
export default function PracticeQuestionCardSubjective() {
  return (
    <div className="min-h-screen bg-[#0E0E1C] p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <StateGroup title="交互演示(简答题:输入 → 模拟提交批改 → 等待 → 批改回执)">
          <InteractiveSubjectiveDemo />
        </StateGroup>

        <StateGroup title="交互演示(选择题:选择 → 模拟提交 → 判定反馈)">
          <InteractiveChoiceDemo />
        </StateGroup>

        <div className="grid grid-cols-2 gap-8">
          <StateGroup title="简答题 · 默认(空作答)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <p className="text-base font-semibold text-white">题干占位文本(简答默认态)</p>
              <AnswerTextarea value="" onChange={() => {}} maxLength={1000} />
              <SubmitButton label="提交批改" disabled />
            </div>
          </StateGroup>

          <StateGroup title="简答题 · 聚焦 Focus(静态呈现)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="要点占位作答文" focused maxLength={1000} />
            </div>
          </StateGroup>

          <StateGroup title="简答题 · 已输入(提交可用)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="要点占位 1 的相关作答内容。" maxLength={1000} />
              <SubmitButton label="提交批改" />
            </div>
          </StateGroup>

          <StateGroup title="批改中 · 等待态(作答保留)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="要点占位 1 的相关作答内容。" disabled maxLength={1000} />
              <SubmitButton label="提交批改" loading />
              <PendingCard />
            </div>
          </StateGroup>

          <StateGroup title="批改失败 · 重试提示(作答保留)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="要点占位 1 的相关作答内容。" maxLength={1000} />
              <FeedbackCard kind="retry" answerText="" />
              <SubmitButton label="提交批改" />
            </div>
          </StateGroup>

          <StateGroup title="已批改 · 答对(全部要点答上)">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="作答覆盖全部要点的占位内容。" disabled maxLength={1000} />
              <FeedbackCard
                kind="grading"
                answerText=""
                points={[
                  { answered: true, pointText: "要点占位 1", comment: "已答上,表述清晰。" },
                  { answered: true, pointText: "要点占位 2", comment: "已答上。" },
                ]}
              />
            </div>
          </StateGroup>

          <StateGroup title="已批改 · 未答全(部分要点答上)">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="作答覆盖部分要点的占位内容。" disabled maxLength={1000} />
              <FeedbackCard
                kind="grading"
                answerText=""
                points={[
                  { answered: true, pointText: "要点占位 1", comment: "已答上,表述清晰。" },
                  { answered: false, pointText: "要点占位 2", comment: "未答上,补充要点占位 2 的相关内容。" },
                ]}
              />
            </div>
          </StateGroup>

          <StateGroup title="已批改 · 答错(要点全部未答上)">
            <div className="flex flex-col gap-4 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="作答未涉及要点的占位内容。" disabled maxLength={1000} />
              <FeedbackCard
                kind="grading"
                answerText=""
                points={[
                  { answered: false, pointText: "要点占位 1", comment: "未答上,作答未涉及该要点。" },
                  { answered: false, pointText: "要点占位 2", comment: "未答上,表述偏离要点。" },
                ]}
              />
            </div>
          </StateGroup>

          <StateGroup title="禁用 Disabled(锁定态)">
            <div className="flex flex-col gap-2 rounded-xl bg-[#15152A] p-6">
              <AnswerTextarea value="要点占位 1 的相关作答内容。" disabled maxLength={1000} />
              <SubmitButton label="提交批改" disabled />
            </div>
          </StateGroup>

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

          <StateGroup title="禁用 Disabled · 客观题(锁定态)">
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
