"use client";

/**
 * 页面背景管理面板(客户端边界):订阅站点背景配置持有层,候选二选一与
 * 动画开关即改即存;装载编排归持有层,失败提示就地呈现。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { BACKGROUND_CANDIDATES } from "@/config/background";
import { Switch } from "@/components/ui/switch";
import { useSiteBackgroundStore } from "@/feature/site-background/presentation/store";

export default function BackgroundConfigPanel() {
  const t = useTranslations("admin.background");
  const store = useSiteBackgroundStore();
  // 装载 action 经选择器订阅取稳定引用:整态订阅的对象随每次 set 更换
  // 身份,直接作 effect 依赖会使装载无限重跑
  const loadConfig = useSiteBackgroundStore((s) => s.loadConfig);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  if (store.loading && store.config === null) {
    return <p data-testid="background-loading">{t("loading")}</p>;
  }
  if (store.config === null) {
    return <p data-testid="background-error">{t("loadError")}</p>;
  }

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      <div role="group" aria-label={t("candidateLabel")} className="flex gap-2">
        {BACKGROUND_CANDIDATES.map((candidate) => (
          <button
            key={candidate}
            type="button"
            data-testid={`candidate-${candidate}`}
            aria-pressed={store.config?.candidate === candidate}
            className="rounded-lg border px-4 py-2 text-sm"
            onClick={() => void store.updateCandidate(candidate)}
          >
            {t(candidate)}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-3 text-sm">
        <span>{t("animationLabel")}</span>
        <Switch
          data-testid="animation-switch"
          checked={store.config.animationEnabled}
          onCheckedChange={(checked) =>
            void store.updateAnimationEnabled(checked)
          }
        />
      </label>
      {store.error !== null && (
        <p data-testid="background-save-error">{t("saveError")}</p>
      )}
    </section>
  );
}
