"use client";

/**
 * 侧栏收缩状态 hook(ITEM-5 AC-1/AC-2,D-06):localStorage 持久化、
 * 默认展开(SSR 稳定初始值)、切换编排。纯浏览器本地状态,不入服务端。
 */
import { useCallback, useEffect, useState } from "react";

export const SIDEBAR_COLLAPSED_KEY = "pm.sidebar.collapsed";

export type UseSidebarCollapsedResult = {
  /** 当前是否收起(false=展开,默认展开) */
  collapsed: boolean;
  /** 切换收缩/展开并持久化 */
  toggle: () => void;
};

export function useSidebarCollapsed(): UseSidebarCollapsedResult {
  // SSR 稳定初始值=展开,客户端挂载后读持久化值(TR-01 水合安全)。
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (stored === "1") {
      setCollapsed(true);
    } else if (stored === "0") {
      setCollapsed(false);
    }
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  return { collapsed, toggle };
}
