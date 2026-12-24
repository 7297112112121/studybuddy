/** admin agent 配置客户端持有层:agent 清单与编辑草稿(整表单受控)、
 * agent 工具集绑定段与发布段;编排 action 调统一接口客户端端点词汇,
 * 竞态守卫与装载落定内化。发布/工具绑定生命周期绑定 agent 选中与保存链
 * (saveDraft 链式提交),与 agent 清单同一持有层。(AXY-31:创建/删除
 * 分支恢复——创建经新建弹窗一步填全,删除经确认弹窗随链级联。)
 * Slices Pattern 按职责拆入本目录,本文件为类型与 creator 组合入口。 */
import { create } from "zustand";

import { createAgentLifecycleSlice } from "./agent-lifecycle-slice";
import { createAgentSlice } from "./agent-slice";
import { createAgentToolsSlice } from "./agent-tools-slice";
import { createDispatchSlice } from "./dispatch-slice";
import { createPublishSlice } from "./publish-slice";
import type { AdminAgentsState } from "./types";

// zustand 官方 推荐写法，后续中间平滑升级
export const useAdminAgentsStore = create<AdminAgentsState>()((...args) => ({
  ...createAgentSlice(...args),
  ...createAgentToolsSlice(...args),
  ...createAgentLifecycleSlice(...args),
  ...createPublishSlice(...args),
  ...createDispatchSlice(...args),
}));
