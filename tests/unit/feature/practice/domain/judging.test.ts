/**
 * 练习判定纯函数单测(src/feature/practice/domain/judging):零桩直测,
 * 证客观题精确比对语义(BR-03)、简答题拒绝(BR-02)与轮完成口径
 * (BR-10/11);真实判定链路归接口轨真依赖直调。
 */
import { describe, expect, it } from "vitest";

import { ApiError } from "@/config/error";
import {
  isRoundComplete,
  judgeObjectiveAnswer,
} from "@/feature/practice/domain/judging";

describe("judgeObjectiveAnswer(客观题判定)", () => {
  it("选择题:所选选项文本与正确答案一致 → correct", () => {
    expect(
      judgeObjectiveAnswer(
        { questionType: "choice", answer: "七层" },
        "七层",
      ),
    ).toBe("correct");
  });

  it("选择题:所选选项文本与正确答案不一致 → wrong", () => {
    expect(
      judgeObjectiveAnswer(
        { questionType: "choice", answer: "七层" },
        "四层",
      ),
    ).toBe("wrong");
  });

  it.each([
    ["对", "对", "correct"],
    ["错", "错", "correct"],
    ["对", "错", "wrong"],
    ["错", "对", "wrong"],
  ])("判断题:正确答案 %s、作答 %s → %s", (answer, userAnswer, expected) => {
    expect(
      judgeObjectiveAnswer(
        { questionType: "true_false", answer },
        userAnswer,
      ),
    ).toBe(expected);
  });

  it("简答题:不属于客观题练习范围,拒绝判定(BR-02)", () => {
    expect(() =>
      judgeObjectiveAnswer(
        { questionType: "short_answer", answer: "要点文本" },
        "任意作答",
      ),
    ).toThrow(ApiError);
  });
});

describe("isRoundComplete(轮完成检测,BR-10/11)", () => {
  it("在库全部题目均已答(无残留)→ true", () => {
    expect(
      isRoundComplete(["q1", "q2"], ["q1", "q2"]),
    ).toBe(true);
  });

  it("存在未答在库题目(跳过算未答)→ false", () => {
    expect(isRoundComplete(["q1"], ["q1", "q2"])).toBe(false);
  });

  it("answered 含已删题目残留,在库全集已答 → 按在库交集判 true(BR-11)", () => {
    expect(
      isRoundComplete(["q1", "q2", "deleted"], ["q1", "q2"]),
    ).toBe(true);
  });

  it("在库题目集为空 → false(防御:空轮不判完成)", () => {
    expect(isRoundComplete(["q1"], [])).toBe(false);
  });
});
