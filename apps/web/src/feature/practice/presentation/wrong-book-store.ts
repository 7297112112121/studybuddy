/**
 * 错题本业务数据客户端持有层(AXY-47,独立于练习作答 store):纯状态与
 * 读编排;编排 action 调统一接口客户端端点词汇(fetchWrongRecords/
 * fetchWrongStats)取数写自身,竞态守卫与失败落态判别内化本文件,本 store
 * 是自身状态的唯一写手,组件只订阅读取(BR-01 会话由端点切面承载)。
 */
import { create } from "zustand";

import {
  fetchWrongRecords,
  fetchWrongStats,
} from "@/feature/practice/requests";
import {
  PRACTICE_WRONG_PAGE_SIZE,
  type PracticeWrongRecordView,
  type PracticeWrongStatsItem,
} from "@/feature/practice/validation";

/** 错题本装载状态:empty/error 为呈现态(BR-06,AC-4/AC-5)。 */
export type WrongBookStatus = "loading" | "ready" | "empty" | "error";

/** 装载序号(竞态守卫:仅最新一次清单装载可写状态,过期回执丢弃,E-3)。 */
let listSeq = 0;

/** 分布装载序号(独立守卫:X-2 分布失败不牵连清单区)。 */
let statsSeq = 0;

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

export const useWrongBookStore = create<WrongBookState>()((set, get) => ({
  status: "loading",
  records: [],
  page: 1,
  pageSize: PRACTICE_WRONG_PAGE_SIZE,
  total: 0,
  hasMore: false,
  stats: [],
  statsStatus: "loading",

  load: async () => {
    const listNext = ++listSeq;
    const statsNext = ++statsSeq;
    set({ status: "loading" });
    await Promise.all([
      // 清单:回执失败臂({ok:false})与网络抛错双路落 error(X-1);竞态
      // 过期回执丢弃(E-3)。分布失败不牵连清单(X-2 区块级独立)。
      fetchWrongRecords(1)
        .then((result) => {
          if (listNext !== listSeq) {
            return;
          }
          if (!result.ok) {
            set({ status: "error" });
            return;
          }
          const view = result.data;
          set({
            records: view.records,
            page: view.page,
            pageSize: view.pageSize,
            total: view.total,
            hasMore: view.hasMore,
            status: view.records.length === 0 ? "empty" : "ready",
          });
        })
        .catch(() => {
          if (listNext === listSeq) {
            set({ status: "error" });
          }
        }),
      fetchWrongStats()
        .then((result) => {
          if (statsNext !== statsSeq) {
            return;
          }
          if (!result.ok) {
            set({ statsStatus: "error" });
            return;
          }
          set({ stats: result.data.items, statsStatus: "ready" });
        })
        .catch(() => {
          if (statsNext === statsSeq) {
            set({ statsStatus: "error" });
          }
        }),
    ]);
  },

  changePage: async (page: number) => {
    const seq = ++listSeq;
    set({ status: "loading" });
    await fetchWrongRecords(page)
      .then((result) => {
        if (seq !== listSeq) {
          return;
        }
        if (!result.ok) {
          set({ status: "error" });
          return;
        }
        const view = result.data;
        set({
          records: view.records,
          page: view.page,
          pageSize: view.pageSize,
          total: view.total,
          hasMore: view.hasMore,
          status: view.records.length === 0 ? "empty" : "ready",
        });
      })
      .catch(() => {
        if (seq === listSeq) {
          set({ status: "error" });
        }
      });
  },

  retry: async () => {
    await get().load();
  },
}));
