/**
 * 组件预览页（dev-only）：左侧分类菜单（四族）+ 锚点定位，仿组件文档站
 * 导航形态。拆分职责：词条演示在 demos/、注册表与时机映射在 registry.ts、
 * 源码映射在 source.ts、词条格在 demo-cell.tsx——本文件只做引导与布局。
 */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import { DemoCell } from "./demo-cell";
import { FAMILIES } from "./registry";

function Preview() {
  const [activeNo, setActiveNo] = useState<number | null>(null);

  const jump = (no: number) => {
    setActiveNo(no);
    document.getElementById(`term-${no}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl gap-8 p-8">
      <aside className="sticky top-8 h-fit w-56 shrink-0">
        <div className="mb-4 flex flex-col gap-1">
          <span className="text-sm font-semibold text-foreground">@studybuddy/ui</span>
          <span className="text-xs text-muted-foreground">组件预览</span>
        </div>
        <nav className="flex flex-col gap-5">
          {FAMILIES.map((family) => (
            <div key={family.key} className="flex flex-col gap-1">
              <span className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {family.title}
              </span>
              {family.demos.map((demo) => (
                <button
                  key={demo.no}
                  type="button"
                  onClick={() => jump(demo.no)}
                  className={`rounded-md px-2 py-1 text-left text-sm transition-colors ${
                    activeNo === demo.no
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {demo.name}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-10">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-foreground">组件预览</h1>
          <p className="text-sm text-muted-foreground">
            按 .agents/rules/术语表.md ui组件术语序号排列；与 app 共用 tokens.css 真源，app 专属皮肤
            （minimal-white/Geist）不在预览。左侧菜单点击定位词条，词条卡右上角查看源代码。
          </p>
        </header>
        {FAMILIES.map((family) => (
          <section key={family.key} className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-foreground">{family.title}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
              {family.demos.map((demo) => (
                <DemoCell key={demo.no} demo={demo} active={activeNo === demo.no} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
