/**
 * (auth) 布局 metadata 测试(AXY-48 收束 CI 变异门:登录注册页 robots 既有负债销项)。
 * 被测面:metadata.robots 逐字锁定(禁索引禁跟进);布局渲染链归 route-guards.test.tsx,不在此重复。
 * 对齐锁定:robots 字面值 { index:false, follow:false } 改动即有意变更,须同步本测试。
 */
import { describe, expect, it, vi } from "vitest";

// 桩:拦住会话门依赖链的真实 authClient 初始化(node 环境无需真实客户端)
vi.mock("@/feature/auth/infrastructure/better-auth.client", () => ({
  authClient: {},
}));

import { metadata } from "@/app/(auth)/layout";

describe("auth-layout metadata(tests/unit/app/(auth)/auth-layout)", () => {
  it("robots 逐字锁定:登录注册页禁索引禁跟进", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
