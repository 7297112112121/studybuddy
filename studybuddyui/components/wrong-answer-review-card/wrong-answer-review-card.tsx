/**
 * 错题回看卡草稿(AXY-47,方案 B 折叠展开型):
 * 收起态=头部行(题型徽标/章节/时间/判定徽标/箭头)+题干单行截断;
 * 点击展开对照详情(客观:选项对照/主观:AI 判定+未答上要点)。
 * 动画规格(motion-design):展开 250ms ease-out(grid-template-rows 0fr→1fr)、
 * 收起 200ms ease-in、箭头 250ms、Hover 150ms(阴影+上移 2px)、Active 100ms(0.98)、
 * Disabled 0.4;motion-reduce 全部直接切换。
 */

import { useState } from "react";

type Judgment = "wrong" | "partial";

type Props = {
  variant?: "objective" | "subjective";
  size?: "M" | "S";
  disabled?: boolean;
  defaultOpen?: boolean;
  stem: string;
  chapter: string;
  askedAt: string;
  userAnswer: string;
  correctAnswer: string;
  options?: string[];
  userOptionIndex?: number;
  correctOptionIndex?: number;
  aiResult?: string;
  missedKeyPoints?: string[];
};

const judgmentBadge: Record<Judgment, { label: string; cls: string }> = {
  wrong: { label: "答错", cls: "bg-[#F53F3F]/10 text-[#F53F3F]" },
  partial: { label: "未答全", cls: "bg-[#FF7D00]/10 text-[#FF7D00]" },
};

function Badge({ judgment }: { judgment: Judgment }) {
  const b = judgmentBadge[judgment];
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${b.cls}`}>
      {b.label}
    </span>
  );
}

function Chevron({ open, disabled }: { open: boolean; disabled: boolean }) {
  return (
    <span
      aria-hidden
      className={`text-[#9A9AB0] transition-transform duration-[250ms] ease-out motion-reduce:transition-none ${
        open ? "rotate-180" : ""
      } ${disabled ? "opacity-40" : ""}`}
    >
      ▼
    </span>
  );
}

export default function WrongAnswerReviewCard({
  variant = "objective",
  size = "M",
  disabled = false,
  defaultOpen = false,
  stem,
  chapter,
  askedAt,
  userAnswer,
  correctAnswer,
  options,
  userOptionIndex,
  correctOptionIndex,
  aiResult,
  missedKeyPoints,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const pad = size === "S" ? "p-4" : "p-6";

  return (
    <article
      role={disabled ? undefined : "button"}
      tabIndex={disabled ? -1 : 0}
      aria-expanded={disabled ? undefined : open}
      className={`rounded-xl border border-[#EEF0F5] bg-white transition-[box-shadow,transform] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-[#5B5BD6] ${
        disabled
          ? "cursor-not-allowed opacity-40"
          : "cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:-translate-y-0.5 hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] active:scale-[0.98] active:duration-100"
      }`}
      aria-disabled={disabled}
      onClick={() => !disabled && setOpen((v) => !v)}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen((v) => !v);
        }
      }}
    >
      <div className={`flex items-center gap-2 ${pad} pb-2`}>
        <span className="rounded bg-[#5B5BD6]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#5B5BD6]">
          {variant === "objective" ? "客观题" : "主观题"}
        </span>
        <span className="text-xs text-[#9A9AB0]">{chapter}</span>
        <span className="text-xs text-[#9A9AB0]">{askedAt}</span>
        <span className="ml-auto">
          <Badge judgment={variant === "objective" ? "wrong" : "partial"} />
        </span>
        <Chevron open={open} disabled={disabled} />
      </div>

      <div className={`${pad} pt-0`}>
        <p className={`font-medium text-[#1A1A2E] ${open ? "" : "truncate"}`}>
          {stem}
        </p>

        {/* 详情区:grid-template-rows 0fr→1fr,禁 height 逐帧动画 */}
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-[250ms] ease-out motion-reduce:transition-none ${
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 duration-200 ease-in"
          }`}
        >
          <div className="overflow-hidden">
            <div className="mt-4 border-t border-[#EEF0F5] pt-4">
              {variant === "objective" && options ? (
                <ul className="flex flex-col gap-2">
                  {options.map((opt, i) => {
                    const isUser = i === userOptionIndex;
                    const isCorrect = i === correctOptionIndex;
                    return (
                      <li
                        key={opt}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                          isUser
                            ? "border-[#F53F3F]/60 bg-[#F53F3F]/10 text-[#F53F3F]"
                            : isCorrect
                              ? "border-[#00B42A]/60 bg-[#00B42A]/10 text-[#00B42A]"
                              : "border-[#EEF0F5] text-[#5B5B6B]"
                        }`}
                      >
                        <span className="font-medium">{String.fromCharCode(65 + i)}</span>
                        <span>{opt}</span>
                        {isUser && <span className="ml-auto text-[10px]">我的作答</span>}
                        {isCorrect && !isUser && (
                          <span className="ml-auto text-[10px]">正确答案</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="rounded-lg border border-[#F53F3F]/60 bg-[#F53F3F]/10 px-3 py-2 text-sm text-[#F53F3F]">
                    <p className="text-[10px] opacity-80">我的作答</p>
                    <p>{userAnswer}</p>
                  </div>
                  <div className="rounded-lg border border-[#00B42A]/60 bg-[#00B42A]/10 px-3 py-2 text-sm text-[#00B42A]">
                    <p className="text-[10px] opacity-80">正确答案要点</p>
                    <p>{correctAnswer}</p>
                  </div>
                  <div className="rounded-lg border border-[#FF7D00]/60 bg-[#FF7D00]/10 px-3 py-2 text-sm text-[#FF7D00]">
                    <p className="text-[10px] opacity-80">AI 判定:未答全</p>
                    <p>{aiResult}</p>
                  </div>
                  <ul className="list-inside list-disc text-sm text-[#5B5B6B]">
                    {(missedKeyPoints ?? []).map((k) => (
                      <li key={k}>未答上要点:{k}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** 陈列区:交互演示 + 全状态陈列组 */
export function WrongAnswerReviewCardShowcase() {
  return (
    <div className="flex flex-col gap-8 bg-white p-8">
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">交互演示(点击头部行展开/收起)</h2>
        <div className="grid grid-cols-2 gap-6">
          <WrongAnswerReviewCard
            stem="示例题干:以下哪一项符合题设条件?"
            chapter="示例章节"
            askedAt="2026-12-18 10:00"
            userAnswer="A"
            correctAnswer="B"
            variant="objective"
            options={["选项甲", "选项乙", "选项丙", "选项丁"]}
            userOptionIndex={0}
            correctOptionIndex={1}
          />
          <WrongAnswerReviewCard
            variant="subjective"
            stem="示例题干:请简述该概念的要点并举例说明。"
            chapter="示例章节"
            askedAt="2026-12-18 10:05"
            userAnswer="示例作答:只答出了第一点,后续要点缺失。"
            correctAnswer="要点一;要点二;要点三"
            aiResult="作答覆盖部分要点,论述不完整。"
            missedKeyPoints={["要点二", "要点三"]}
          />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-[#1A1A2E]">状态陈列</h2>
        <div className="grid grid-cols-2 gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">Hover(阴影加深+上移 2px,150ms)</p>
            <div className="[&>*]:shadow-[0_2px_8px_rgba(0,0,0,0.08)] [&>*]:-translate-y-0.5">
              <WrongAnswerReviewCard
                stem="示例题干:以下哪一项符合题设条件?"
                chapter="示例章节"
                askedAt="2026-12-18 10:00"
                userAnswer="A"
                correctAnswer="B"
                options={["选项甲", "选项乙", "选项丙", "选项丁"]}
                userOptionIndex={0}
                correctOptionIndex={1}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">Active(按压 scale 0.98,100ms)</p>
            <div className="[&>*]:scale-[0.98]">
              <WrongAnswerReviewCard
                stem="示例题干:以下哪一项符合题设条件?"
                chapter="示例章节"
                askedAt="2026-12-18 10:00"
                userAnswer="A"
                correctAnswer="B"
                options={["选项甲", "选项乙", "选项丙", "选项丁"]}
                userOptionIndex={0}
                correctOptionIndex={1}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">Disabled(opacity 0.4,not-allowed)</p>
            <WrongAnswerReviewCard
              disabled
              stem="示例题干:以下哪一项符合题设条件?"
              chapter="示例章节"
              askedAt="2026-12-18 10:00"
              userAnswer="A"
              correctAnswer="B"
              options={["选项甲", "选项乙", "选项丙", "选项丁"]}
              userOptionIndex={0}
              correctOptionIndex={1}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">展开态·主观(250ms ease-out 后)</p>
            <WrongAnswerReviewCard
              variant="subjective"
              defaultOpen
              stem="示例题干:请简述该概念的要点并举例说明。"
              chapter="示例章节"
              askedAt="2026-12-18 10:05"
              userAnswer="示例作答:只答出了第一点,后续要点缺失。"
              correctAnswer="要点一;要点二;要点三"
              aiResult="作答覆盖部分要点,论述不完整。"
              missedKeyPoints={["要点二", "要点三"]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">紧凑 S 档(内边距 16px)</p>
            <WrongAnswerReviewCard
              size="S"
              stem="示例题干:以下哪一项符合题设条件?"
              chapter="示例章节"
              askedAt="2026-12-18 10:00"
              userAnswer="A"
              correctAnswer="B"
              options={["选项甲", "选项乙", "选项丙", "选项丁"]}
              userOptionIndex={0}
              correctOptionIndex={1}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[#9A9AB0]">长题干截断(收起态单行省略)</p>
            <WrongAnswerReviewCard
              stem="示例超长题干:这里是一段很长的题干内容,用于验证收起态下单行截断省略的表现,超出卡片宽度的文字应以省略号收尾,展开后完整换行呈现全部内容。"
              chapter="示例章节"
              askedAt="2026-12-18 10:00"
              userAnswer="A"
              correctAnswer="B"
              options={["选项甲", "选项乙", "选项丙", "选项丁"]}
              userOptionIndex={0}
              correctOptionIndex={1}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
