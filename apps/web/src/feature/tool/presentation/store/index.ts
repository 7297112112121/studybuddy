/**
 * 工具客户端持有层:平台工具清单与工具表单草稿(连接配置可变区文本
 * 承载)、启停与禁用确认弹窗编排;编排 action 调统一接口客户端端点词汇
 * (tool),竞态守卫与装载落定内化。agent 面板的工具集绑定态归 agent
 * 配置持有层(admin),本持有层只承载工具页段。
 * Slices Pattern 按职责拆入本目录,本文件为类型与 creator 组合入口。
 */
import { create } from "zustand";

import { createToolCredentialSlice } from "./tool-credential-slice";
import { createToolGroupSlice } from "./tool-group-slice";
import { createToolSlice } from "./tool-slice";
import { createToolToggleSlice } from "./tool-toggle-slice";
import type { ToolState } from "./types";

// zustand 官方 推荐写法，后续中间平滑升级
export const useToolStore = create<ToolState>()((...args) => ({
  ...createToolSlice(...args),
  ...createToolToggleSlice(...args),
  ...createToolGroupSlice(...args),
  ...createToolCredentialSlice(...args),
}));
