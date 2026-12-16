/**
 * RootLayout 测试(AXY-48 收束 CI 变异门:根布局既有无覆盖负债销项)。
 * 被测面:metadata 锁定、html/body 类词汇、背景承载挂载、Intl Provider 透传;
 * 路由组守卫渲染链归 route-guards.test.tsx,不在此重复。
 * 说明:React 客户端渲染剥离 html/body 外壳且 next/font 为编译期静态求值
 * (运行时不可达,源码处以 Stryker disable 行级豁免),故 html/body 断言走
 * 返回元素树 props 而非 DOM。
 * 对齐锁定:metadata/类词汇字面值改动即有意变更,须同步本测试。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

// 桩:next/font 在单测管线无运行时导出(编译期求值),桩接防导入崩溃;
// 调用断言无意义,细节锁定走渲染壳 className 字面值
const fontMocks = vi.hoisted(() => ({
  geistSans: vi.fn((config: { variable: string }) => ({
    variable: config.variable,
  })),
  geistMono: vi.fn((config: { variable: string }) => ({
    variable: config.variable,
  })),
}));
const messagesStub = vi.hoisted(() => ({
  auth: { welcome: "欢迎回来" },
}));

const appBackgroundMock = vi.hoisted(() => ({
  lastProps: null as Record<string, unknown> | null,
}));

const siteBackgroundMocks = vi.hoisted(() => ({
  getSiteBackgroundConfig: vi.fn(),
  resolveSiteBackgroundConfig: vi.fn(),
}));

vi.mock("next/font/google", () => ({
  Geist: fontMocks.geistSans,
  Geist_Mono: fontMocks.geistMono,
}));
vi.mock("next-intl/server", () => ({
  getMessages: vi.fn(async () => messagesStub),
}));
vi.mock("next-intl", () => ({
  NextIntlClientProvider: (props: {
    messages: unknown;
    children: ReactNode;
  }) => (
    <div
      data-testid="intl-provider"
      data-messages={JSON.stringify(props.messages)}
    >
      {props.children}
    </div>
  ),
}));
vi.mock("@/components/AppBackground", () => ({
  default: (props: Record<string, unknown>) => {
    appBackgroundMock.lastProps = props;
    return <div data-testid="app-background" />;
  },
}));
vi.mock(
  "@/feature/site-background/application/usecases/queries",
  () => siteBackgroundMocks,
);
vi.mock(
  "@/feature/site-background/domain/site-background",
  () => siteBackgroundMocks,
);

import RootLayout, { metadata } from "@/app/layout";

type HtmlProps = {
  lang?: string;
  className?: string;
  children: ReactElement<{ className?: string; children: ReactNode[] }>;
};

beforeEach(() => {
  siteBackgroundMocks.getSiteBackgroundConfig.mockReset();
  siteBackgroundMocks.resolveSiteBackgroundConfig.mockReset();
  appBackgroundMock.lastProps = null;
  siteBackgroundMocks.getSiteBackgroundConfig.mockResolvedValue({
    candidate: "aurora",
    animationEnabled: true,
  });
  siteBackgroundMocks.resolveSiteBackgroundConfig.mockReturnValue({
    candidate: "stars",
    animationEnabled: false,
  });
});

afterEach(() => {
  cleanup();
});

describe("root-layout(tests/unit/app/root-layout)", () => {
  it("metadata 逐字锁定:标题与描述字面值", () => {
    expect(metadata).toEqual({
      title: "AI 学业陪伴",
      description: "你的规划、任务和情绪,都在一个账号里。",
    });
  });

  it("渲染壳:html/body 词汇逐字锁定,背景承载与 Intl 透传在位", async () => {
    const view = (await RootLayout({
      children: <p data-testid="page-child">正文</p>,
      params: Promise.resolve({}),
    })) as ReactElement<HtmlProps>;

    expect(view.props.lang).toBe("zh-CN");
    expect(view.props.className).toBe(
      "--font-geist-sans --font-geist-mono h-full antialiased",
    );
    const body = view.props.children;
    expect(body.props.className).toBe("min-h-full flex flex-col");

    const { container } = render(view);
    const [, provider] = body.props.children as ReactElement<{
      "data-testid"?: string;
      messages?: unknown;
      children?: ReactNode;
    }>[];
    expect(
      container.querySelector("[data-testid='app-background']"),
    ).not.toBeNull();
    expect(provider.props.messages).toEqual(messagesStub);
    expect(
      container
        .querySelector("[data-testid='intl-provider']")
        ?.querySelector("[data-testid='page-child']"),
    ).not.toBeNull();
  });

  it("背景承载按配置取值:候选与动画开关透传 AppBackground", async () => {
    const view = (await RootLayout({
      children: <p>正文</p>,
      params: Promise.resolve({}),
    })) as ReactElement<HtmlProps>;
    render(view);
    expect(appBackgroundMock.lastProps).toEqual({
      candidate: "aurora",
      animationEnabled: true,
    });
  });

  it("配置读取失败走出厂回退:resolve 以 null 调用并透传回退值", async () => {
    siteBackgroundMocks.getSiteBackgroundConfig.mockRejectedValue(
      new Error("读失败"),
    );
    const view = (await RootLayout({
      children: <p>正文</p>,
      params: Promise.resolve({}),
    })) as ReactElement<HtmlProps>;
    render(view);
    expect(siteBackgroundMocks.resolveSiteBackgroundConfig).toHaveBeenCalledWith(
      null,
    );
    expect(appBackgroundMock.lastProps).toEqual({
      candidate: "stars",
      animationEnabled: false,
    });
  });
});
