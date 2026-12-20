"use client";

/**
 * 工作台卡片壳(纯展示骨架):标题 + 内容区;上移/下移/移除操作栏
 * 实现归 plan_and_implement(签名见 contracts.ts WorkbenchCardProps)。
 */
import type { WorkbenchCardProps } from "./contracts";

export default function WorkbenchCard({ title, children }: WorkbenchCardProps) {
  return (
    <section
      data-testid="workbench-card"
      className="rounded-2xl border border-border bg-muted/40 p-4"
    >
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
