/**
 * 练习业务数据客户端持有层:纯状态、收窄迁移函数与读/写编排;编排 action
 * 调用统一接口客户端端点词汇(practice/requests 与题库 bank/requests 复用
 * 读面)发起请求,竞态守卫、失败落态判别与写后失效内化本文件,本 store 是
 * 自身状态的唯一写手,组件只订阅读取。
 * 判定呈现为两段式:本地即时判定(localJudge,设计 D-07 零等待)先行呈现,
 * 服务端复核落定后清本地态;判定未返回时 submitError 落态、所选保留
 * (BR-05/AC-5),可原样重试。
 * Slices Pattern 按职责拆入本目录,本文件为类型与 creator 组合入口。
 */
import { create } from "zustand";

import { createAnswerSlice } from "./answer-slice";
import { createGradingSlice } from "./grading-slice";
import { createSessionSlice } from "./session-slice";
import type { PracticeState } from "./types";

export type { PracticeScope } from "./types";

// zustand 官方 推荐写法，后续中间平滑升级
export const usePracticeStore = create<PracticeState>()((...args) => ({
  ...createSessionSlice(...args),
  ...createAnswerSlice(...args),
  ...createGradingSlice(...args),
}));
