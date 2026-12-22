/**
 * 文件作用:站点背景配置客户端持有层:纯状态、取数装载与即改即存写编排
 * (经请求层写自身,失败回滚上次成功值);面板呈现不归本层。
 */
import { create } from "zustand";

import {
  DEFAULT_BACKGROUND_CANDIDATE,
  type BackgroundCandidate,
} from "@/config/background";
import { type ApiErrorCode, type ApiResult } from "@/config/error";
import { DEFAULT_SKIN, type Skin } from "@/config/skin";
import {
  fetchSiteBackgroundConfig,
  fetchUpdateSiteBackgroundConfig,
} from "@/feature/site-background/requests";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

type SiteBackgroundState = {
  config: SiteBackgroundConfigView | null;
  loading: boolean;
  saving: boolean;
  error: ApiErrorCode | null;
  loadConfig: () => Promise<void>;
  updateCandidate: (candidate: BackgroundCandidate) => Promise<void>;
  updateAnimationEnabled: (enabled: boolean) => Promise<void>;
  updateSkin: (skin: Skin) => Promise<void>;
};

export const useSiteBackgroundStore = create<SiteBackgroundState>()(
  (set, get) => {
    /** 即改即存公共编排:乐观写本地 → 提交 → 失败回滚上次成功值并置错误码。 */
    const updateConfig = async (
      candidate: BackgroundCandidate,
      animationEnabled: boolean,
      skin: Skin,
    ): Promise<void> => {
      const previous = get().config;
      const optimistic: SiteBackgroundConfigView = {
        candidate,
        animationEnabled,
        skin,
      };
      set({ saving: true, error: null, config: optimistic });
      const result: ApiResult<SiteBackgroundConfigView, ApiErrorCode> =
        await fetchUpdateSiteBackgroundConfig(optimistic);
      if (result.ok) {
        set({ config: result.data, saving: false, error: null });
        return;
      }
      set({ config: previous, saving: false, error: result.error });
    };

    return {
      config: null,
      loading: false,
      saving: false,
      error: null,
      loadConfig: async () => {
        set({ loading: true, error: null });
        const result = await fetchSiteBackgroundConfig();
        if (result.ok) {
          set({ config: result.data, loading: false, error: null });
          return;
        }
        set({ loading: false, error: result.error });
      },
      updateCandidate: async (candidate) => {
        await updateConfig(
          candidate,
          get().config?.animationEnabled ?? false,
          get().config?.skin ?? DEFAULT_SKIN,
        );
      },
      updateAnimationEnabled: async (enabled) => {
        await updateConfig(
          get().config?.candidate ?? DEFAULT_BACKGROUND_CANDIDATE,
          enabled,
          get().config?.skin ?? DEFAULT_SKIN,
        );
      },
      updateSkin: async (skin) => {
        await updateConfig(
          get().config?.candidate ?? DEFAULT_BACKGROUND_CANDIDATE,
          get().config?.animationEnabled ?? false,
          skin,
        );
      },
    };
  },
);
