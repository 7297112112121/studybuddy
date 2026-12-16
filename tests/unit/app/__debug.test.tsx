import { describe, expect, it, vi } from "vitest";

const fontMocks = vi.hoisted(() => ({
  geistSans: vi.fn((c: { variable: string }) => ({ variable: c.variable })),
  geistMono: vi.fn((c: { variable: string }) => ({ variable: c.variable })),
}));
vi.mock("next/font/google", () => ({ Geist: fontMocks.geistSans, Geist_Mono: fontMocks.geistMono }));
vi.mock("next-intl/server", () => ({ getMessages: vi.fn(async () => ({})) }));
vi.mock("next-intl", () => ({
  NextIntlClientProvider: (props: { messages: unknown; children: React.ReactNode }) => (
    <div data-testid="intl">{props.children}</div>
  ),
}));
vi.mock("@/components/AppBackground", () => ({ default: () => <div data-testid="bg" /> }));

import RootLayout from "@/app/layout";

describe("debug", () => {
  it("dump", async () => {
    const view = await RootLayout({ children: <p>x</p>, params: Promise.resolve({}) });
    const body = (view as React.ReactElement<{ children: React.ReactElement<{ children: unknown }> }>).props.children;
    console.log("BODY CHILDREN TYPE:", Array.isArray(body.props.children));
    console.log("JSON:", JSON.stringify(body.props.children)?.slice(0, 500));
    expect(true).toBe(true);
  });
});
