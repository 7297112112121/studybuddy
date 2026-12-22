/**
 * 站点背景配置域校验契约单元测试:schema 断言形态(校验纪律);契约随
 * 设计落盘已完整,预期绿基线(同 admin-model-configs 接口测试先例)。
 */
import { describe, expect, it } from "vitest";

import {
  siteBackgroundConfigUpdateSchema,
  siteBackgroundConfigViewSchema,
} from "@/feature/site-background/validation";

describe("siteBackgroundConfigUpdateSchema 合法输入", () => {
  it.each([
    ["星点候选加动画开", { candidate: "stars", animationEnabled: true }],
    ["极光候选加动画关", { candidate: "aurora", animationEnabled: false }],
    [
      "水墨留白候选加动画关",
      { candidate: "white-art", animationEnabled: false },
    ],
  ])("两项整体提交通过(%s)", (_name, input) => {
    expect(siteBackgroundConfigUpdateSchema.safeParse(input).success).toBe(
      true,
    );
  });
});

describe("siteBackgroundConfigUpdateSchema 非法输入", () => {
  it.each([
    ["候选值域外(night)", { candidate: "night", animationEnabled: true }],
    ["候选缺失", { animationEnabled: true }],
    ["开关缺失", { candidate: "stars" }],
    ["开关非布尔(字符串)", { candidate: "stars", animationEnabled: "on" }],
    ["非对象体(数组)", ["stars"]],
  ])("拒绝(%s)", (_name, input) => {
    expect(siteBackgroundConfigUpdateSchema.safeParse(input).success).toBe(
      false,
    );
  });
});

describe("siteBackgroundConfigViewSchema", () => {
  it("响应 wire 契约接受合法视图形状", () => {
    expect(
      siteBackgroundConfigViewSchema.safeParse({
        candidate: "stars",
        animationEnabled: false,
      }).success,
    ).toBe(true);
  });

  it("响应 wire 契约拒绝值域外候选", () => {
    expect(
      siteBackgroundConfigViewSchema.safeParse({
        candidate: "night",
        animationEnabled: false,
      }).success,
    ).toBe(false);
  });
});
