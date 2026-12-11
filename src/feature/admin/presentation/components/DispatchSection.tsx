"use client";

/**
 * 投送管理区段(AXY-32 骨架,闹钟式形态):规则清单 + 逐条启停开关 +
 * 新建入口;启停与删除经风险确认弹窗(由面板层承载),本件纯呈现,
 * 选择与开合语义经回调上抛。
 */
import { useTranslations } from "next-intl";

import type { DispatchRuleView } from "@/feature/dispatch/validation";
import { Switch } from "@/components/ui/switch";

type DispatchSectionProps = {
  rules: DispatchRuleView[];
  /** 目标 agent 是否已发布(未发布不呈现配置面,BR-2 前提)。 */
  agentPublished: boolean;
  /** 新建弹窗开合态。 */
  createOpen: boolean;
  creating: boolean;
  createError: boolean;
  /** 风险弹窗承载的待变更启停(null 即弹窗关)。 */
  pendingToggle: { ruleId: string; enabled: boolean } | null;
  /** 风险弹窗承载的待删除规则 id(null 即弹窗关)。 */
  pendingDeleteId: string | null;
  loadError: boolean;
  onRetry: () => void;
  onCreate: () => void;
  onCancelCreate: () => void;
  onSubmitCreate: (input: {
    scheduleSpec: import("@/feature/dispatch/validation").DispatchScheduleSpec;
    actionType: import("@/feature/dispatch/validation").DispatchActionType;
    contentText: string;
    enabled: boolean;
  }) => void;
  /** 开关翻动(发起启停,风险弹窗开合入口)。 */
  onToggleRequest: (ruleId: string, enabled: boolean) => void;
  onConfirmToggle: () => void;
  onCancelToggle: () => void;
  onDeleteRequest: (ruleId: string) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
};

export default function DispatchSection(props: DispatchSectionProps) {
  const t = useTranslations("admin");

  return (
    <section
      data-testid="dispatch-section"
      className="border-t border-border px-4 py-4"
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium">{t("dispatch.title")}</h3>
        {props.agentPublished && (
          <button
            type="button"
            onClick={props.onCreate}
            className="h-8 rounded-lg border border-primary/50 px-3 text-xs text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
          >
            {t("dispatch.create")}
          </button>
        )}
      </div>
      {!props.agentPublished ? (
        <p className="text-xs text-muted-foreground">
          {t("dispatch.unpublishedHint")}
        </p>
      ) : props.loadError ? (
        <div className="flex items-center gap-2 text-xs text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("dispatch.loadFailed")}</span>
          <button
            type="button"
            onClick={props.onRetry}
            className="rounded-md border border-destructive/50 px-2 py-0.5 font-medium transition-colors hover:bg-destructive/10"
          >
            {t("panel.retry")}
          </button>
        </div>
      ) : props.rules.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("dispatch.emptyList")}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {props.rules.map((rule) => (
            <li
              key={rule.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm">
                  {t(`dispatch.action.${rule.actionType}`)} · {rule.contentText}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t(`dispatch.mode.${rule.scheduleSpec.mode}`)}
                  {rule.scheduleSpec.time ? ` ${rule.scheduleSpec.time}` : ""}
                  {rule.scheduleSpec.onceAt
                    ? ` ${rule.scheduleSpec.onceAt.slice(0, 16).replace("T", " ")}`
                    : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => props.onDeleteRequest(rule.id)}
                  className="rounded-md border border-destructive/40 px-2 py-0.5 text-xs text-destructive transition-colors hover:bg-destructive/10"
                >
                  {t("panel.delete")}
                </button>
                <Switch
                  aria-label={`${t("dispatch.toggleAria")} ${rule.id}`}
                  checked={rule.enabled}
                  onCheckedChange={(checked) =>
                    props.onToggleRequest(rule.id, checked)
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
