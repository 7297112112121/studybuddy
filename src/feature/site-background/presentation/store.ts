/**
 * 文件作用:站点背景配置客户端持有层:纯状态、取数装载与即改即存写编排
 * (经请求层写自身,失败回滚上次成功值);面板呈现不归本层。
 */
import { create } from "zustand";

import type { BackgroundCandidate } from "@/config/background";
import type { ApiErrorCode } from "@/config/error";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

type SiteBackgroundState = {
  config: SiteBackgroundConfigView | null;
  loading: boolean;
  saving: boolean;
  error: ApiErrorCode | null;
  loadConfig: () => Promise<void>;
  updateCandidate: (candidate: BackgroundCandidate) => Promise<void>;
  updateAnimationEnabled: (enabled: boolean) => Promise<void>;
};

export const useSiteBackgroundStore = create<SiteBackgroundState>()(() => ({
  config: null,
  loading: false,
  saving: false,
  error: null,
  loadConfig: async () => {
    // TODO: 调 fetchSiteBackgroundConfig 装载 config,失败置 error
  },
  updateCandidate: async (_candidate: BackgroundCandidate) => {
    // TODO: 即改即存——乐观写本地,调 fetchUpdateSiteBackgroundConfig,
    // 失败回滚上次成功值并置 error
  },
  updateAnimationEnabled: async (_enabled: boolean) => {
    // TODO: 同 updateCandidate 的即改即存语义,仅开关字段不同
  },
}));
