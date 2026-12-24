/**
 * 课堂域路由词汇单测(routes.ts):定位参数解析(单个非空字符串成立,
 * 缺省/数组/空串归 null)与课堂代码定位链接派生(编码代码标识)
 * (AC-3/AC-4、BR-04)。
 */
import { describe, expect, it } from "vitest";

import {
  classroomCodeHref,
  parseClassroomCodeParam,
} from "@/feature/classroom/presentation/routes";

describe("课堂域路由词汇", () => {
  it("定位参数解析:单个非空字符串产出代码标识,缺省/数组/空串归 null", () => {
    expect(parseClassroomCodeParam({ codeId: "c2" })).toBe("c2");
    expect(parseClassroomCodeParam({})).toBeNull();
    expect(parseClassroomCodeParam({ codeId: ["c2", "c3"] })).toBeNull();
    expect(parseClassroomCodeParam({ codeId: "" })).toBeNull();
  });

  it("定位链接派生:携带编码后的 codeId 查询参数", () => {
    expect(classroomCodeHref("c2")).toBe("/classroom?codeId=c2");
    expect(classroomCodeHref("a b")).toBe("/classroom?codeId=a%20b");
  });
});
