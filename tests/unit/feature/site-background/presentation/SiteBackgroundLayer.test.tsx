/**
 * 全站背景配置段(服务端流式动态段)单测:元素树断言(async 服务端组件
 * 不入客户端渲染管线,与 root-layout 的 html/body 断言同法);配置读取
 * 桩接,回退纯函数为真实实现。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { getSiteBackgroundConfigMock } = vi.hoisted(() => ({
  getSiteBackgroundConfigMock: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: vi.fn(async () => {}),
}));
vi.mock("@/feature/site-background/application/usecases/queries", () => ({
  getSiteBackgroundConfig: getSiteBackgroundConfigMock,
}));

import SiteBackgroundLayer from "@/feature/site-background/presentation/SiteBackgroundLayer";

/** 背景段产出元素树上的 AppBackground 入参形状(结构性断言,不导入组件类型)。 */
type LayerElementProps = {
  candidate?: string;
  animationEnabled?: boolean;
};

beforeEach(() => {
  getSiteBackgroundConfigMock.mockReset();
  getSiteBackgroundConfigMock.mockResolvedValue({
    candidate: "aurora",
    animationEnabled: true,
  });
});

describe("SiteBackgroundLayer(元素树断言)", () => {
  it("配置读取成功:候选与动画开关透传 AppBackground", async () => {
    const element =
      (await SiteBackgroundLayer()) as ReactElement<LayerElementProps>;
    expect(element.props).toEqual({
      candidate: "aurora",
      animationEnabled: true,
    });
  });

  it("配置读取失败走出厂回退:resolve 以 null 调用并透传回退值", async () => {
    getSiteBackgroundConfigMock.mockRejectedValue(new Error("读失败"));
    const element =
      (await SiteBackgroundLayer()) as ReactElement<LayerElementProps>;
    expect(element.props).toEqual({
      candidate: "stars",
      animationEnabled: false,
    });
  });
});
