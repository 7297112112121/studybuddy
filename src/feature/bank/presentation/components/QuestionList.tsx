"use client";

/**
 * 题目列表:当前章节题目纵向排列;排序(追加序)由读端点承载。
 */
import type { BankQuestionView } from "@/feature/bank/validation";
import QuestionItem from "./QuestionItem";

export default function QuestionList({
  questions,
  onRemove,
}: {
  questions: BankQuestionView[];
  onRemove: (questionId: string) => void;
}) {
  return (
    <ul data-testid="bank-question-items">
      {questions.map((question) => (
        <QuestionItem
          key={question.id}
          question={question}
          onRemove={onRemove}
        />
      ))}
    </ul>
  );
}
