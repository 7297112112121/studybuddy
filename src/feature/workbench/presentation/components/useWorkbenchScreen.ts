/**
 * 工作台屏模块根状态机 hook:挂载触发布局装载,后续按布局触发各卡读取
 * 与交互回调接线。编排主体实现归 plan_and_implement。
 */
import { useEffect } from "react";

import { useWorkbenchStore } from "@/feature/workbench/presentation/store";

export function useWorkbenchScreen() {
  useEffect(() => {
    void useWorkbenchStore.getState().hydrateLayout();
  }, []);

  // TODO(AXY-55):订阅 store 派生布局/卡片状态与操作回调(plan_and_implement)。
  return {};
}
