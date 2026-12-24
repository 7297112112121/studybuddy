"use client";

/**
 * (app) 布局组:登录态客户端守卫——探测端点归一未授权即跳登录页;
 * 探测语义对齐统一接口客户端契约切面失败分支策略(UNAUTHORIZED 统一跳登录)。
 */
import { useEffect } from "react";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    fetch("/api/entries", { method: "GET" })
      .then((response) => response.json())
      .then((body: { ok: boolean; error?: string }) => {
        if (!body.ok && body.error === "UNAUTHORIZED") {
          window.location.href = "/login";
        }
      })
      .catch(() => {});
  }, []);
  return (
    <div>
      <nav>
        <a href="/">内容纳管</a>
        <a href="/numbering">编号管理</a>
      </nav>
      {children}
    </div>
  );
}
