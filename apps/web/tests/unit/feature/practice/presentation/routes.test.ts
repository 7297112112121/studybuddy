/**
 * 练习页 URL 参数解析纯函数测试:合法范围与缺参/非法形态;
 * 纯函数零桩直测(呈现基线,随骨架落盘即绿)。
 */
import { describe, expect, it } from "vitest";

import { parsePracticeScope } from "@/feature/practice/presentation/routes";

describe("parsePracticeScope(练习范围参数解析)", () => {
  it("subject/chapter 均为非空字符串 → 解析为范围", () => {
    expect(
      parsePracticeScope({ subject: "计算机网络", chapter: "第三章" }),
    ).toEqual({ subject: "计算机网络", chapter: "第三章" });
  });

  it.each([
    ["缺 subject", { chapter: "第三章" }],
    ["缺 chapter", { subject: "计算机网络" }],
    ["subject 为空串", { subject: "", chapter: "第三章" }],
    ["chapter 为空串", { subject: "计算机网络", chapter: "" }],
    ["subject 为数组形态", { subject: ["a"], chapter: "第三章" }],
  ])("%s → null", (_name, params) => {
    expect(parsePracticeScope(params)).toBeNull();
  });
});
