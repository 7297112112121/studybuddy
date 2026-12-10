"use client";

/**
 * 高危配置折叠区(受控字段 + 内部展开 UI 态):默认收起,首次展开需经
 * 警示确认层,确认后自由收放;「恢复框架默认」整组回默认值。误配会破坏
 * 上下文压缩与中断语义,故与调优区分区呈现。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { AgentContextConfigView } from "@/feature/admin/validation";
import {
  CONTEXT_BUFFER_RATIO_MAX,
  CONTEXT_RESERVE_RATIO_MAX,
  CONTEXT_TRIGGER_RATIO_MAX,
} from "@/feature/admin/validation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type AgentDangerousConfigProps = {
  context: AgentContextConfigView;
  stopOnReject: boolean;
  interruptionRaiseCancelledError: boolean;
  modifiedFields: ReadonlySet<string>;
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  onChangeContext: (patch: Partial<AgentContextConfigView>) => void;
  onChangeReact: (patch: {
    stopOnReject: boolean;
    interruptionRaiseCancelledError: boolean;
  }) => void;
  onResetDefaults: () => void;
};

/** 压缩三比例字段元数据:界限与开闭区间随框架 pydantic 约束。 */
const RATIO_FIELDS = [
  { key: "triggerRatio", max: CONTEXT_TRIGGER_RATIO_MAX, minExclusive: true },
  { key: "reserveRatio", max: CONTEXT_RESERVE_RATIO_MAX, minExclusive: true },
  {
    key: "contextBufferRatio",
    max: CONTEXT_BUFFER_RATIO_MAX,
    minExclusive: false,
  },
] as const;

const TEXTAREA_FIELDS = [
  { key: "compressionPrompt", rows: 8 },
  { key: "summaryTemplate", rows: 8 },
] as const;

export default function AgentDangerousConfig(props: AgentDangerousConfigProps) {
  const t = useTranslations("admin");
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <Collapsible
      open={expanded}
      onOpenChange={(open) => setExpanded(open)}
      className="rounded-lg border border-destructive/40"
    >
      <div className="flex items-center justify-between px-3 py-2">
        <CollapsibleTrigger
          disabled={props.disabled}
          onClick={() => !expanded && setConfirming(true)}
          className="flex items-center gap-2 text-sm font-medium text-destructive transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span aria-hidden>⚠</span>
          {t("config.dangerous.title")}
        </CollapsibleTrigger>
        {expanded && (
          <button
            type="button"
            disabled={props.disabled}
            onClick={props.onResetDefaults}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground hover:underline disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("config.dangerous.resetDefaults")}
          </button>
        )}
      </div>
      <CollapsibleContent>
        <div className="flex flex-col gap-4 border-t border-destructive/30 px-3 py-3">
          <p className="text-xs text-muted-foreground">
            {t("config.dangerous.warning")}
          </p>
          {RATIO_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1">
              <Label
                className="text-xs text-muted-foreground"
                htmlFor={field.key}
              >
                {t(`config.field.${field.key}`)}
              </Label>
              <input
                id={field.key}
                type="number"
                step="0.05"
                value={props.context[field.key]}
                disabled={props.disabled}
                aria-invalid={
                  props.fieldErrors.has(field.key) ? true : undefined
                }
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) {
                    props.onChangeContext({
                      [field.key]: value,
                    } as Partial<AgentContextConfigView>);
                  }
                }}
                className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
              />
              <p className="text-[11px] text-muted-foreground">
                {field.minExclusive
                  ? t("config.error.ratioRangeOpen", { max: field.max })
                  : t("config.error.ratioRange", { max: field.max })}
              </p>
              {props.fieldErrors.has(field.key) && (
                <p className="text-xs text-destructive">
                  {t(`config.error.${field.key}`)}
                </p>
              )}
            </div>
          ))}
          {TEXTAREA_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1">
              <Label
                className="text-xs text-muted-foreground"
                htmlFor={field.key}
              >
                {t(`config.field.${field.key}`)}
              </Label>
              <textarea
                id={field.key}
                rows={field.rows}
                value={props.context[field.key]}
                disabled={props.disabled}
                onChange={(event) =>
                  props.onChangeContext({
                    [field.key]: event.target.value,
                  } as Partial<AgentContextConfigView>)
                }
                className="resize-y rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
              />
            </div>
          ))}
          <div className="flex flex-col gap-1">
            <Label
              className="text-xs text-muted-foreground"
              htmlFor="summary-schema"
            >
              {t("config.field.summarySchema")}
            </Label>
            <textarea
              id="summary-schema"
              rows={8}
              value={JSON.stringify(props.context.summarySchema, null, 2)}
              disabled={props.disabled}
              aria-invalid={
                props.fieldErrors.has("summarySchema") ? true : undefined
              }
              onChange={(event) => {
                try {
                  props.onChangeContext({
                    summarySchema: JSON.parse(event.target.value),
                  });
                } catch {
                  // 解析失败暂不写回草稿,保存时以字段错误拦截
                }
              }}
              className="resize-y rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
            />
            {props.fieldErrors.has("summarySchema") && (
              <p className="text-xs text-destructive">
                {t("config.error.summarySchema")}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label
              className="text-xs text-muted-foreground"
              htmlFor="stop-on-reject"
            >
              {t("config.field.stopOnReject")}
            </Label>
            <Switch
              id="stop-on-reject"
              checked={props.stopOnReject}
              disabled={props.disabled}
              onCheckedChange={(checked) =>
                props.onChangeReact({
                  stopOnReject: checked,
                  interruptionRaiseCancelledError:
                    props.interruptionRaiseCancelledError,
                })
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label
              className="text-xs text-muted-foreground"
              htmlFor="interruption-raise-cancelled"
            >
              {t("config.field.interruptionRaiseCancelledError")}
            </Label>
            <Switch
              id="interruption-raise-cancelled"
              checked={props.interruptionRaiseCancelledError}
              disabled={props.disabled}
              onCheckedChange={(checked) =>
                props.onChangeReact({
                  stopOnReject: props.stopOnReject,
                  interruptionRaiseCancelledError: checked,
                })
              }
            />
          </div>
        </div>
      </CollapsibleContent>
      <AlertDialog
        open={confirming}
        onOpenChange={(nextOpen) => !nextOpen && setConfirming(false)}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {t("config.dangerous.confirmTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("config.dangerous.confirmDesc")}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirming(false)}>
              {t("panel.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false);
                setExpanded(true);
              }}
            >
              {t("config.dangerous.confirmExpand")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Collapsible>
  );
}
