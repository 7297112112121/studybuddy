// @vitest-environment jsdom
/**
 * 侧栏收缩 hook 单测(ITEM-5 S-9,AC-1/2,D-06):toggle 翻转、
 * localStorage 持久化、读取初始化;mock 边界:无(jsdom localStorage 直用)。
 * 注:「默认展开」例(无持久化值时 collapsed=false)骨架字面值即满足,
 * 归实现期随 hook 实装复核,不作为红靶。
 */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useSidebarCollapsed } from "@/components/layout/use-sidebar-collapsed";

const KEY = "pm.sidebar.collapsed";

describe("useSidebarCollapsed", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("S-9 toggle 翻转收缩状态并持久化", () => {
    const { result } = renderHook(() => useSidebarCollapsed());
    expect(result.current.collapsed).toBe(false);
    act(() => {
      result.current.toggle();
    });
    expect(result.current.collapsed).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBe("1");
    act(() => {
      result.current.toggle();
    });
    expect(result.current.collapsed).toBe(false);
    expect(window.localStorage.getItem(KEY)).toBe("0");
  });

  it("S-9b 读取初始化:持久化值 1 时初始为收缩", () => {
    window.localStorage.setItem(KEY, "1");
    const { result } = renderHook(() => useSidebarCollapsed());
    expect(result.current.collapsed).toBe(true);
  });

  it("S-9c 读取初始化:持久化值 0 时初始为展开", () => {
    window.localStorage.setItem(KEY, "0");
    const { result } = renderHook(() => useSidebarCollapsed());
    expect(result.current.collapsed).toBe(false);
  });
});
