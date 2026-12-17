/**
 * 错题回看卡(AXY-47):只读快照回看(BR-04),折叠展开型——收起态一行
 * 题干+判定徽标,点击头部行展开对照详情;主观形态含 AI 判定与未答上要点
 * (BR-05)。设计蓝本:studybuddyui/components/wrong-answer-review-card
 * (草稿条目,按主项目约定重写;动画规格 250ms/200ms 见 prompt.md)。
 */
"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { PracticeWrongRecordView } from "@/feature/practice/validation";

type Props = {
  record: PracticeWrongRecordView;
};

export default function WrongReviewCard({ record }: Props) {
  const t = useTranslations("practice.wrongBook");
  const [open, setOpen] = useState(false);
  const subjective = record.questionType === "short_answer";

  return (
    <article
      role="button"
      tabIndex={0}
      aria-expanded={open}
      className="cursor-pointer rounded-xl border border-[#EEF0F5] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-[box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#5B5BD6]"
      data-testid="wrong-review-card"
      onClick={() => setOpen((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen((v) => !v);
        }
      }}
    >
      <div className="flex items-center gap-2 p-6 pb-2">
        <span className="rounded bg-[#5B5BD6]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#5B5BD6]">
          {subjective ? t("subjectiveLabel") : t("objectiveLabel")}
        </span>
        <span className="text-xs text-[#9A9AB0]">{record.chapter}</span>
        <span
          className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium ${
            record.aiResult === "partial"
              ? "bg-[#FF7D00]/10 text-[#FF7D00]"
              : "bg-[#F53F3F]/10 text-[#F53F3F]"
          }`}
        >
          {record.aiResult === "partial" ? t("partialBadge") : t("wrongBadge")}
        </span>
        <span
          aria-hidden
          className={`text-[#9A9AB0] transition-transform duration-[250ms] ease-out motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
        >
          ▼
        </span>
      </div>
      <div className="p-6 pt-0">
        <p className={`font-medium text-[#1A1A2E] ${open ? "" : "truncate"}`}>
          {record.stem}
        </p>
        {open && <Detail record={record} />}
      </div>
    </article>
  );
}

/** 展开详情:客观=选项对照,主观=作答/要点/AI 判定/未答上要点(BR-05)。 */
function Detail({ record }: { record: PracticeWrongRecordView }) {
  const t = useTranslations("practice.wrongBook");
  if (record.questionType !== "short_answer" && record.options) {
    const userIndex = record.options.indexOf(record.userAnswer);
    const correctIndex = record.options.indexOf(record.answer);
    return (
      <ul className="mt-4 flex flex-col gap-2 border-t border-[#EEF0F5] pt-4">
        {record.options.map((opt, i) => {
          const isUser = i === userIndex;
          const isCorrect = i === correctIndex;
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
              {isUser && (
                <span className="ml-auto text-[10px]">
                  {t("myAnswerLabel")}
                </span>
              )}
              {isCorrect && !isUser && (
                <span className="ml-auto text-[10px]">
                  {t("correctAnswerLabel")}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="mt-4 flex flex-col gap-4 border-t border-[#EEF0F5] pt-4">
      <div className="rounded-lg border border-[#F53F3F]/60 bg-[#F53F3F]/10 px-3 py-2 text-sm text-[#F53F3F]">
        <p className="text-[10px] opacity-80">{t("myAnswerLabel")}</p>
        <p>{record.userAnswer}</p>
      </div>
      <div className="rounded-lg border border-[#00B42A]/60 bg-[#00B42A]/10 px-3 py-2 text-sm text-[#00B42A]">
        <p className="text-[10px] opacity-80">{t("pointsLabel")}</p>
        <p>{(record.keyPoints ?? [record.answer]).join(";")}</p>
      </div>
      <div className="rounded-lg border border-[#FF7D00]/60 bg-[#FF7D00]/10 px-3 py-2 text-sm text-[#FF7D00]">
        <p className="text-[10px] opacity-80">{t("aiJudgeLabel")}</p>
        <ul className="list-inside list-disc">
          {(record.missedKeyPoints ?? []).map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
