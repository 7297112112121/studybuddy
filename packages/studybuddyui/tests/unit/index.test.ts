/**
 * 桶导出词汇清单锁定测试：index.ts 是库的公开词汇面，导出成员即词条
 * （登记于 .agents/rules/术语表.md ui组件术语）。
 * 对齐锁定：导出成员存在性，改动即有意变更，须同步登记术语表词条。
 */
import { describe, expect, it } from "vitest";

import * as UI from "@/index";

const EXPECTED_EXPORTS = [
  "Button",
  "buttonVariants",
  "AuroraBackground",
  "StarsBackground",
  "WhiteArtBackground",
  "Card",
  "CardAction",
  "CardContent",
  "CardDescription",
  "CardFooter",
  "CardHeader",
  "CardTitle",
  "Select",
  "SelectContent",
  "SelectGroup",
  "SelectItem",
  "SelectLabel",
  "SelectScrollDownButton",
  "SelectScrollUpButton",
  "SelectSeparator",
  "SelectTrigger",
  "SelectValue",
  "Alert",
  "AlertTitle",
  "AlertDescription",
  "AlertAction",
  "AlertDialog",
  "AlertDialogAction",
  "AlertDialogCancel",
  "AlertDialogContent",
  "AlertDialogDescription",
  "AlertDialogFooter",
  "AlertDialogHeader",
  "AlertDialogMedia",
  "AlertDialogOverlay",
  "AlertDialogPortal",
  "AlertDialogTitle",
  "AlertDialogTrigger",
  "Collapsible",
  "CollapsibleTrigger",
  "CollapsibleContent",
  "Dialog",
  "DialogClose",
  "DialogContent",
  "DialogDescription",
  "DialogFooter",
  "DialogHeader",
  "DialogOverlay",
  "DialogPortal",
  "DialogTitle",
  "DialogTrigger",
  "Input",
  "Label",
  "Markdown",
  "Switch",
  "Tabs",
  "TabsList",
  "TabsTrigger",
  "TabsContent",
  "tabsListVariants",
  "Textarea",
  "Tooltip",
  "TooltipContent",
  "TooltipProvider",
  "TooltipTrigger",
] as const;

describe("桶导出词汇清单(src/index)", () => {
  it.each(EXPECTED_EXPORTS)("%s 在桶导出中存在", (name) => {
    expect(UI[name]).toBeDefined();
  });
});
