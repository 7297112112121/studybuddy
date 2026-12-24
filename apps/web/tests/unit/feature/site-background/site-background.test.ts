/**
 * 站点背景配置域纯函数单元测试:行投影(含界面风格)与无记录出厂回退;
 * 场景编号对照【场景表确认】S1/S2(界面风格投影与默认毛玻璃回退)。
 * 界面风格投影与回退在设计期为待实现壳,相关用例预期红(实现缺失型)。
 */
import { describe, expect, it } from "vitest";

import { resolveSiteBackgroundConfig } from "@/feature/site-background/domain/site-background";

describe("resolveSiteBackgroundConfig 无记录出厂回退", () => {
  it("无记录(null)时回退出厂值:星点候选加动画关加毛玻璃风格", () => {
    expect(resolveSiteBackgroundConfig(null)).toEqual({
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    });
  });
});

describe("resolveSiteBackgroundConfig 行投影", () => {
  it("星点记录投影为视图,动画开,毛玻璃风格", () => {
    expect(
      resolveSiteBackgroundConfig({
        candidate: "stars",
        animationEnabled: true,
        skin: "glass",
      }),
    ).toEqual({ candidate: "stars", animationEnabled: true, skin: "glass" });
  });

  it("极光记录投影为视图,动画关,极简白风格", () => {
    expect(
      resolveSiteBackgroundConfig({
        candidate: "aurora",
        animationEnabled: false,
        skin: "minimal-white",
      }),
    ).toEqual({
      candidate: "aurora",
      animationEnabled: false,
      skin: "minimal-white",
    });
  });
});
