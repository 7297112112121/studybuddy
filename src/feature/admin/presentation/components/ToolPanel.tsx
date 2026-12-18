"use client";

/**
 * 工具管理面板:左清单(分类与启用徽标)右详情;mcp 工具走编辑表单,
 * 内部工具只读展示仅启停;禁用已绑定工具时列受影响 agent 确认弹窗。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TOOL_CATEGORY_INTERNAL } from "@/feature/tool/validation";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

type ToolPanelProps = {
  tools: AdminToolView[];
  selectedId: string | null;
  draft: ToolDraft | null;
  fieldErrors: ReadonlySet<string>;
  saveError: boolean;
  loadError: boolean;
  /** 启停请求在途:确认钮与开关禁用防双发。 */
  toggling: boolean;
  /** 禁用确认弹窗载荷:非 null 即弹窗开,确认/取消归 store 收口。 */
  kickAgents: { agentId: string; agentName: string }[] | null;
  kickLoading: boolean;
  /** 工具组视图与组停用弹窗载荷(提供时清单区呈现组行,组级整体启停)。 */
  groups?: AdminToolGroupView[];
  groupKickAgents?: { agentId: string; agentName: string }[] | null;
  groupKickLoading?: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: ToolDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onToggle: (tool: AdminToolView, enabled: boolean) => void;
  onConfirmKick: () => void;
  onCancelKick: () => void;
  /** 组级启停与组停用确认弹窗回调(确认防线同单工具;弹窗上下文归 store)。 */
  onToggleGroup?: (groupKey: string, enabled: boolean) => void;
  onConfirmGroupKick?: () => void;
  onCancelGroupKick?: () => void;
  onRetry: () => void;
};

function CategoryBadge({
  category,
  label,
}: {
  category: string;
  label: string;
}) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
        category === TOOL_CATEGORY_INTERNAL
          ? "bg-muted text-muted-foreground"
          : "bg-primary/10 text-primary"
      }`}
    >
      {label}
    </span>
  );
}

/** 清单行共用形:名+分类徽标+启停状态点;组内成员行缩进复用同形。 */
function ToolRow({
  tool,
  active,
  categoryLabel,
  enabledLabel,
  disabledLabel,
  onSelect,
}: {
  tool: AdminToolView;
  active: boolean;
  categoryLabel: string;
  enabledLabel: string;
  disabledLabel: string;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(tool.id)}
      className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
        active
          ? "border-primary bg-accent"
          : "border-transparent hover:bg-muted active:bg-accent"
      }`}
    >
      <span className="flex items-center gap-2">
        <span className="truncate text-sm font-medium">{tool.name}</span>
        <CategoryBadge category={tool.category} label={categoryLabel} />
      </span>
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${
            tool.enabled ? "bg-emerald-500" : "bg-muted-foreground/40"
          }`}
        />
        {tool.enabled ? enabledLabel : disabledLabel}
      </span>
    </button>
  );
}

export default function ToolPanel(props: ToolPanelProps) {
  const t = useTranslations("admin");
  const selected =
    props.tools.find((tool) => tool.id === props.selectedId) ?? null;
  const isNew = selected === null && props.selectedId !== null;
  const draft = props.draft;
  const kickAgents = props.kickAgents ?? [];
  // 组折叠态(本地呈现词汇):默认展开,组头点击切换,组级开关不受影响
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const toggleCollapsed = (groupKey: string) =>
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });

  const fieldTone = (key: string) =>
    props.fieldErrors.has(key) ? "border-destructive" : "border-input";

  const errorText = (key: string) => t(`tools.error.${key}`);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside
        data-testid="tool-list"
        className="flex w-[280px] shrink-0 flex-col border-r border-border"
      >
        <div className="p-4">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            {t("tools.create")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          {(props.groups ?? []).map((group) => (
            <div
              key={group.groupKey}
              data-testid={`tool-group-${group.groupKey}`}
              className="border-b border-border"
            >
              <div className="flex items-center gap-2 px-4 py-2.5">
                <button
                  type="button"
                  aria-expanded={!collapsedKeys.has(group.groupKey)}
                  onClick={() => toggleCollapsed(group.groupKey)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    aria-hidden
                    className="shrink-0 text-[10px] text-muted-foreground"
                  >
                    {collapsedKeys.has(group.groupKey) ? "▸" : "▾"}
                  </span>
                  <span className="truncate text-sm font-medium">
                    {group.name}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {t("tools.groupMemberCount", {
                      count: group.memberToolIds.length,
                    })}
                  </span>
                </button>
                <Switch
                  id={`tool-group-${group.groupKey}`}
                  aria-label={group.name}
                  checked={group.enabled}
                  disabled={props.toggling}
                  onCheckedChange={(checked) =>
                    props.onToggleGroup?.(group.groupKey, checked)
                  }
                />
              </div>
              {!collapsedKeys.has(group.groupKey) &&
                props.tools
                  .filter((tool) => group.memberToolIds.includes(tool.id))
                  .map((tool) => (
                    <div key={tool.id} className="pl-6">
                      <ToolRow
                        tool={tool}
                        active={tool.id === props.selectedId}
                        categoryLabel={
                          tool.category === TOOL_CATEGORY_INTERNAL
                            ? t("tools.categoryInternal")
                            : t("tools.categoryMcp")
                        }
                        enabledLabel={t("tools.enabled")}
                        disabledLabel={t("tools.disabled")}
                        onSelect={props.onSelect}
                      />
                    </div>
                  ))}
            </div>
          ))}
          {props.loadError ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span aria-hidden>⚠</span>
                <span>{t("tools.loadFailed")}</span>
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                >
                  {t("tools.retry")}
                </button>
              </div>
            </div>
          ) : props.tools.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("tools.emptyList")}
            </p>
          ) : (
            props.tools
              .filter(
                (tool) =>
                  !(props.groups ?? []).some((group) =>
                    group.memberToolIds.includes(tool.id),
                  ),
              )
              .map((tool) => (
                <ToolRow
                  key={tool.id}
                  tool={tool}
                  active={tool.id === props.selectedId}
                  categoryLabel={
                    tool.category === TOOL_CATEGORY_INTERNAL
                      ? t("tools.categoryInternal")
                      : t("tools.categoryMcp")
                  }
                  enabledLabel={t("tools.enabled")}
                  disabledLabel={t("tools.disabled")}
                  onSelect={props.onSelect}
                />
              ))
          )}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        {selected?.category === TOOL_CATEGORY_INTERNAL ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1">
                <Label className="text-xs text-muted-foreground">
                  {t("tools.name")}
                </Label>
                <p className="text-sm">{selected.name}</p>
              </div>
              {selected.key !== null && (
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-muted-foreground">
                    {t("tools.key")}
                  </Label>
                  <p className="font-mono text-xs text-muted-foreground">
                    {selected.key}
                  </p>
                </div>
              )}
              {selected.description !== "" && (
                <div className="flex flex-col gap-1">
                  <Label className="text-xs text-muted-foreground">
                    {t("tools.description")}
                  </Label>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {selected.description}
                  </p>
                </div>
              )}
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                {t("tools.readonlyNotice")}
              </p>
            </div>
            <div className="flex items-center gap-2 border-t border-border px-4 py-4">
              <Switch
                id="tool-state"
                checked={selected.enabled}
                disabled={props.toggling}
                onCheckedChange={(checked) => props.onToggle(selected, checked)}
              />
              <Label
                htmlFor="tool-state"
                className="text-xs text-muted-foreground"
              >
                {selected.enabled ? t("tools.enabled") : t("tools.disabled")}
              </Label>
            </div>
          </>
        ) : draft == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("tools.emptyDetail")}
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="tool-name"
                >
                  {t("tools.name")}
                </Label>
                <input
                  id="tool-name"
                  value={draft.name}
                  aria-invalid={
                    props.fieldErrors.has("name") ? true : undefined
                  }
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      name: event.target.value,
                    })
                  }
                  className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("name")}`}
                />
                {props.fieldErrors.has("name") && (
                  <p className="text-xs text-destructive">
                    {errorText("name")}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="tool-description"
                >
                  {t("tools.description")}
                </Label>
                <textarea
                  id="tool-description"
                  rows={3}
                  value={draft.description}
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      description: event.target.value,
                    })
                  }
                  className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="tool-team-developed"
                >
                  {t("tools.teamDeveloped")}
                </Label>
                <Switch
                  id="tool-team-developed"
                  checked={draft.isTeamDeveloped}
                  onCheckedChange={(checked) =>
                    props.onDraftChange({
                      ...draft,
                      isTeamDeveloped: checked,
                    })
                  }
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="tool-transport"
                >
                  {t("tools.transport")}
                </Label>
                <select
                  id="tool-transport"
                  value={draft.transport}
                  onChange={(event) =>
                    props.onDraftChange({
                      ...draft,
                      transport: event.target.value as ToolDraft["transport"],
                    })
                  }
                  className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="streamable_http">
                    {t("tools.transportHttp")}
                  </option>
                  <option value="stdio">{t("tools.transportStdio")}</option>
                </select>
              </div>
              {draft.transport === "streamable_http" ? (
                <>
                  <div className="flex flex-col gap-1">
                    <Label
                      className="text-xs text-muted-foreground"
                      htmlFor="tool-url"
                    >
                      {t("tools.url")}
                    </Label>
                    <input
                      id="tool-url"
                      value={draft.url}
                      aria-invalid={
                        props.fieldErrors.has("url") ? true : undefined
                      }
                      onChange={(event) =>
                        props.onDraftChange({
                          ...draft,
                          url: event.target.value,
                        })
                      }
                      className={`h-10 rounded-lg border bg-muted/60 px-3 font-mono text-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("url")}`}
                    />
                    {props.fieldErrors.has("url") && (
                      <p className="text-xs text-destructive">
                        {errorText("url")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label
                      className="text-xs text-muted-foreground"
                      htmlFor="tool-headers"
                    >
                      {t("tools.headers")}
                    </Label>
                    <textarea
                      id="tool-headers"
                      rows={3}
                      value={draft.headersText}
                      placeholder='{"Authorization": "Bearer …"}'
                      aria-invalid={
                        props.fieldErrors.has("headers") ? true : undefined
                      }
                      onChange={(event) =>
                        props.onDraftChange({
                          ...draft,
                          headersText: event.target.value,
                        })
                      }
                      className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("headers")}`}
                    />
                    {props.fieldErrors.has("headers") && (
                      <p className="text-xs text-destructive">
                        {errorText("headers")}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1">
                    <Label
                      className="text-xs text-muted-foreground"
                      htmlFor="tool-command"
                    >
                      {t("tools.command")}
                    </Label>
                    <input
                      id="tool-command"
                      value={draft.command}
                      aria-invalid={
                        props.fieldErrors.has("command") ? true : undefined
                      }
                      onChange={(event) =>
                        props.onDraftChange({
                          ...draft,
                          command: event.target.value,
                        })
                      }
                      className={`h-10 rounded-lg border bg-muted/60 px-3 font-mono text-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("command")}`}
                    />
                    {props.fieldErrors.has("command") && (
                      <p className="text-xs text-destructive">
                        {errorText("command")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label
                      className="text-xs text-muted-foreground"
                      htmlFor="tool-args"
                    >
                      {t("tools.args")}
                    </Label>
                    <textarea
                      id="tool-args"
                      rows={2}
                      value={draft.argsText}
                      placeholder='["run", "--rm", "srv"]'
                      aria-invalid={
                        props.fieldErrors.has("args") ? true : undefined
                      }
                      onChange={(event) =>
                        props.onDraftChange({
                          ...draft,
                          argsText: event.target.value,
                        })
                      }
                      className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("args")}`}
                    />
                    {props.fieldErrors.has("args") && (
                      <p className="text-xs text-destructive">
                        {errorText("args")}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label
                      className="text-xs text-muted-foreground"
                      htmlFor="tool-env"
                    >
                      {t("tools.env")}
                    </Label>
                    <textarea
                      id="tool-env"
                      rows={3}
                      value={draft.envText}
                      placeholder='{"API_KEY": "…"}'
                      aria-invalid={
                        props.fieldErrors.has("env") ? true : undefined
                      }
                      onChange={(event) =>
                        props.onDraftChange({
                          ...draft,
                          envText: event.target.value,
                        })
                      }
                      className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring ${fieldTone("env")}`}
                    />
                    {props.fieldErrors.has("env") && (
                      <p className="text-xs text-destructive">
                        {errorText("env")}
                      </p>
                    )}
                  </div>
                </>
              )}
              {isNew && (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                  {t("tools.newDisabledHint")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-border px-4 py-4">
              {props.saveError && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span aria-hidden>⚠</span>
                  <span>{t("tools.saveFailed")}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={props.onSave}
                  className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                >
                  {t("tools.save")}
                </button>
                <button
                  type="button"
                  onClick={props.onDiscard}
                  className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
                >
                  {t("panel.discard")}
                </button>
                {!isNew && selected !== null && (
                  <div className="ml-auto flex items-center gap-2">
                    <Switch
                      id="tool-mcp-state"
                      checked={selected.enabled}
                      disabled={props.toggling}
                      onCheckedChange={(checked) =>
                        props.onToggle(selected, checked)
                      }
                    />
                    <Label
                      htmlFor="tool-mcp-state"
                      className="text-xs text-muted-foreground"
                    >
                      {selected.enabled
                        ? t("tools.enabled")
                        : t("tools.disabled")}
                    </Label>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
      <AlertDialog
        open={props.kickAgents !== null}
        onOpenChange={(open) => {
          if (!open) props.onCancelKick();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("tools.kickTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("tools.kickDesc", { count: kickAgents.length })}
          </AlertDialogDescription>
          {props.kickLoading ? (
            <p className="text-xs text-muted-foreground">
              {t("tools.kickLoading")}
            </p>
          ) : (
            <ul className="max-h-40 overflow-y-auto rounded-lg border border-border bg-muted/60 p-2 text-xs text-muted-foreground">
              {kickAgents.map((agent) => (
                <li key={agent.agentId} className="py-0.5">
                  {agent.agentName}
                </li>
              ))}
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("tools.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={props.kickLoading || props.toggling}
              onClick={props.onConfirmKick}
            >
              {t("tools.kickConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* 组停用确认弹窗:受影响 agent 反查载荷,确认防线与单工具同构(BR-6) */}
      <AlertDialog
        open={(props.groupKickAgents ?? null) !== null}
        onOpenChange={(open) => {
          if (!open) props.onCancelGroupKick?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{t("tools.groupKickTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("tools.groupKickDesc", {
              count: (props.groupKickAgents ?? []).length,
            })}
          </AlertDialogDescription>
          {props.groupKickLoading ? (
            <p className="text-xs text-muted-foreground">
              {t("tools.kickLoading")}
            </p>
          ) : (
            <ul className="max-h-40 overflow-y-auto rounded-lg border border-border bg-muted/60 p-2 text-xs text-muted-foreground">
              {(props.groupKickAgents ?? []).map((agent) => (
                <li key={agent.agentId} className="py-0.5">
                  {agent.agentName}
                </li>
              ))}
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("tools.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={props.groupKickLoading || props.toggling}
              onClick={() => props.onConfirmGroupKick?.()}
            >
              {t("tools.groupKickConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
