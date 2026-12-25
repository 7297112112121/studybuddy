"use client";

/**
 * CLI 令牌页组合层(UI-6):页面容器与标题接线,零状态;
 * 令牌状态机由 CliTokenSection 持有(UI-5 原样复用)。
 */
import { CliTokenSection } from "./CliTokenSection";

export function CliTokenPageClient() {
  return (
    <div className="mx-auto w-full max-w-4xl p-8">
      <h1 className="text-xl font-semibold">CLI 令牌</h1>
      <div className="mt-6">
        <CliTokenSection />
      </div>
    </div>
  );
}
