/**
 * 全站背景配置段(服务端流式动态段)单测:元素树断言(async 服务端组件
 * 不入客户端渲染管线,与 root-layout 的 html/body 断言同法);配置读取
 * 桩接,回退纯函数为真实实现。
 * AXY-61:同段输出界面风格承载标记(data-skin)与背景挂接两子元素;标记
 * 承载值的回退路径依赖域投影,设计期预期红(实现缺失型)。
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

type MarkerProps = {
  "data-testid"?: string;
  "data-skin"?: string;
  hidden?: boolean;
  "aria-hidden"?: string;
};

type LayerFragmentProps = {
  children: [ReactElement<MarkerProps>, ReactElement<LayerElementProps>];
};

async function renderLayer() {
  const element =
    (await SiteBackgroundLayer()) as ReactElement<LayerFragmentProps>;
  const [marker, background] = element.props.children;
  return { marker, background };
}

beforeEach(() => {
  getSiteBackgroundConfigMock.mockReset();
  getSiteBackgroundConfigMock.mockResolvedValue({
    candidate: "aurora",
    animationEnabled: true,
    skin: "minimal-white",
  });
});

describe("SiteBackgroundLayer(元素树断言)", () => {
  it("配置读取成功:候选与动画开关透传 AppBackground,界面风格挂承载标记", async () => {
    const { marker, background } = await renderLayer();
    expect(background.props).toEqual({
      candidate: "aurora",
      animationEnabled: true,
    });
    expect(marker.props["data-testid"]).toBe("site-skin-marker");
    expect(marker.props["data-skin"]).toBe("minimal-white");
    expect(marker.props.hidden).toBe(true);
    expect(marker.props["aria-hidden"]).toBe("true");
  });

  it("配置读取失败走出厂回退:背景回退星点动画关,界面风格回退毛玻璃", async () => {
    getSiteBackgroundConfigMock.mockRejectedValue(new Error("读失败"));
    const { marker, background } = await renderLayer();
    expect(background.props).toEqual({
      candidate: "stars",
      animationEnabled: false,
    });
    expect(marker.props["data-skin"]).toBe("glass");
  });
});
