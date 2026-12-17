/**
 * 错题本业务数据客户端持有层(AXY-47,独立于练习作答 store):纯状态与
 * 读编排;编排 action 调统一接口客户端端点词汇(fetchWrongRecords/
 * fetchWrongStats)取数写自身,竞态守卫与失败落态判别内化本文件,本 store
 * 是自身状态的唯一写手,组件只订阅读取(BR-01 会话由端点切面承载)。
 */
import { create } from "zustand";

import {
  PRACTICE_WRONG_PAGE_SIZE,
  type PracticeWrongRecordView,
  type PracticeWrongStatsItem,
} from "@/feature/practice/validation";

/** 错题本装载状态:empty/error 为呈现态(BR-06,AC-4/AC-5)。 */
export type WrongBookStatus = "loading" | "ready" | "empty" | "error";

type WrongBookState = {
  status: WrongBookStatus;
  records: PracticeWrongRecordView[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  stats: PracticeWrongStatsItem[];
  /** 分布区块独立失败态(X-2:分布失败不牵连清单区)。 */
  statsStatus: "loading" | "ready" | "error";
  /** 进页装载:并发清单+分布,落置空态/失败态(BR-06/AC-4/AC-5)。 */
  load: () => Promise<void>;
  /** 翻页:换页装载清单,分布不重取(E-3);快速翻页以最后请求为准。 */
  changePage: (page: number) => Promise<void>;
  /** 失败重试:按当前页重新装载(X-1/X-2)。 */
  retry: () => Promise<void>;
};

export const useWrongBookStore = create<WrongBookState>()(() => ({
  status: "loading",
  records: [],
  page: 1,
  pageSize: PRACTICE_WRONG_PAGE_SIZE,
  total: 0,
  hasMore: false,
  stats: [],
  statsStatus: "loading",

  load: async () => {
    // TODO(AXY-47): plan_and_implement 实现——并发 fetchWrongRecords(page)+
    // fetchWrongStats,竞态守卫(装载序号仅最新回执可写),清单空+分布空落
    // empty,请求失败落 error(BR-06/AC-4/AC-5);实现时引入
    // fetchWrongRecords/fetchWrongStats(本文件暂不引用)。
  },

  changePage: async (page: number) => {
    void page;
    // TODO(AXY-47): plan_and_implement 实现——以 page 重取清单(分布不重
    // 取),竞态守卫同 load(E-3)。
  },

  retry: async () => {
    // TODO(AXY-47): plan_and_implement 实现——按当前 page 重新装载(X-1/X-2)。
  },
}));
