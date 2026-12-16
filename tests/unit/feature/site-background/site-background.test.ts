/**
 * 站点背景配置域纯函数单元测试:行投影与无记录出厂回退;实现为设计壳,
 * 预期红(实现缺失型),实现落地后转绿。
 */
import { describe, expect, it } from "vitest";

import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";

describe("resolveSiteBackgroundConfig 无记录出厂回退", () => {
  it("无记录(null)时回退出厂值:星点候选加动画关", () => {
    expect(resolveSiteBackgroundConfig(null)).toEqual({
      candidate: "stars",
      animationEnabled: false,
    });
  });
});

describe("resolveSiteBackgroundConfig 行投影", () => {
  it("星点记录投影为视图,动画开", () => {
    expect(
      resolveSiteBackgroundConfig({
        candidate: "stars",
        animationEnabled: true,
      }),
    ).toEqual({ candidate: "stars", animationEnabled: true });
  });

  it("极光记录投影为视图,动画关", () => {
    expect(
      resolveSiteBackgroundConfig({
        candidate: "aurora",
        animationEnabled: false,
      }),
    ).toEqual({ candidate: "aurora", animationEnabled: false });
  });
});
