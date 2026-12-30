/**
 * 词条格：标签+时机+演示，右上角「源代码」弹出库自身的 Dialog 看实现。
 */
import { useState } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../src/index";
import { HINTS, type Demo } from "./registry";
import { SOURCE } from "./source";

/** 词条格：id 供侧栏锚点定位，active 时高亮 ring。 */
export function DemoCell({ demo, active }: { demo: Demo; active: boolean }) {
  const [sourceOpen, setSourceOpen] = useState(false);
  return (
    <div
      id={`term-${demo.no}`}
      className={`flex scroll-mt-6 flex-col gap-2 rounded-lg border p-4 ${
        active ? "border-ring ring-2 ring-ring/50" : "border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            {demo.no} {demo.name}
          </span>
          <span className="text-xs text-muted-foreground/70">{HINTS[demo.no]}</span>
        </div>
        <button
          type="button"
          onClick={() => setSourceOpen(true)}
          className="shrink-0 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          源代码
        </button>
      </div>
      <div className="rounded-lg bg-card p-4">{demo.node}</div>
      <Dialog open={sourceOpen} onOpenChange={setSourceOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {demo.no} {demo.name} 源代码
            </DialogTitle>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto text-xs leading-5">{SOURCE[demo.no]}</pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
