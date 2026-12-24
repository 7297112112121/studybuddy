/**
 * /practice 页面薄壳测试:零业务逻辑,仅透传 searchParams(subject/chapter
 * 字符串判定与归 undefined);组合层装配经 barrel 桩接断言元素 props。
 */
import { describe, expect, it, vi } from "vitest";

import PracticePage from "@/app/(app)/practice/page";

vi.mock("@/feature/practice", () => ({
  PracticePageClient: () => null,
}));

function resolve(params: Record<string, unknown>) {
  return PracticePage({ searchParams: Promise.resolve(params) as never });
}

describe("PracticePage 薄壳透传", () => {
  it("字符串参数透传 subject/chapter 给组合层", async () => {
    const element = await resolve({
      subject: "计算机网络",
      chapter: "第三章",
    });
    expect(element.props).toEqual({
      subject: "计算机网络",
      chapter: "第三章",
    });
  });

  it("非字符串参数(数组/原始值)与缺参归 undefined", async () => {
    const element = await resolve({ subject: ["计算机网络"], chapter: 3 });
    expect(element.props).toEqual({ subject: undefined, chapter: undefined });
    const empty = await resolve({});
    expect(empty.props).toEqual({ subject: undefined, chapter: undefined });
  });
});
