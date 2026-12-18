"use client";

/**
 * agent 配置表单(受控纯展示):基础与调优区平铺 + 高危折叠区委托
 * AgentDangerousConfig;修改字段高亮自证,字段值经 onDraftChange 整对象
 * 上抛,本件不持业务状态。引导配置区段已随 AXY-29 收敛退役。
 */
import { useTranslations } from "next-intl";

import type {
  AdminAgentView,
  AgentContextConfigView,
} from "@/feature/admin/validation";
import type { AdminToolView } from "@/feature/tool/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import {
  deriveSelectedGroupKeys,
  deriveToolGroups,
} from "@/feature/tool/domain/tool-groups";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import AgentDangerousConfig from "./AgentDangerousConfig";
import AgentToolsSection from "./AgentToolsSection";

type AgentConfigFormProps = {
  draft: AdminAgentView;
  /** 平台模型配置清单(绑定模型下拉源)。 */
  modelConfigs: ModelConfigView[];
  /** 平台工具清单(工具区段复选源)。 */
  tools: AdminToolView[];
  /** 选中工具 id 集合(整组替换草稿)。 */
  agentToolIds: ReadonlySet<string>;
  /** 修改字段键集合(未保存高亮自证)。 */
  modifiedFields: ReadonlySet<string>;
  /** 校验失败字段键集合(保存拦截就地呈现)。 */
  fieldErrors: ReadonlySet<string>;
  disabled: boolean;
  /** 预定义实例只读白名单:除模型绑定外全字段禁改(BR-03,AXY-50)。 */
  isPreset?: boolean;
  onDraftChange: (draft: AdminAgentView) => void;
  /** 工具复选勾选/取消(草稿写回)。 */
  onToggleTool: (toolId: string, checked: boolean) => void;
};

/** 调优区数值字段元数据:maxIters/宽限迭代归 reactConfig,其余归
 *  contextConfig,取值与提交按组分派。 */
const NORMAL_NUMBER_FIELDS = [
  { key: "maxIters", group: "react", id: "max-iters" },
  { key: "structuredOutputGraceIters", group: "react", id: "grace-iters" },
  { key: "toolResultLimit", group: "context", id: "tool-result-limit" },
  { key: "maxImageNum", group: "context", id: "max-image-num" },
] as const;

/** 调优区布尔字段元数据。 */
const NORMAL_BOOLEAN_FIELDS = [
  { key: "compressionToolEnabled", id: "compression-tool-enabled" },
  {
    key: "compressionFallbackToTruncation",
    id: "compression-fallback-truncation",
  },
] as const;

export default function AgentConfigForm(props: AgentConfigFormProps) {
  const t = useTranslations("admin");
  const { draft } = props;
  const chat = draft.chatConfig;
  // 预定义实例只读白名单:模型绑定下拉保持可选,其余字段一律禁改
  const presetLock = props.isPreset === true;
  if (chat === null || chat === undefined) {
    return null;
  }
  const contextChanged = (key: string) => props.modifiedFields.has(key);

  const patchContext = (patch: Partial<AgentContextConfigView>) =>
    props.onDraftChange({
      ...draft,
      chatConfig: {
        ...chat,
        contextConfig: { ...chat.contextConfig, ...patch },
      },
    });

  const fieldTone = (key: string) =>
    props.modifiedFields.has(key) ? "border-primary" : "border-input";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
      {presetLock && (
        <p className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
          {t("preset.presetBadge")} · {t("preset.presetReadonlyHint")}
        </p>
      )}
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-name">
          {t("panel.name")}
        </Label>
        <input
          id="agent-name"
          value={draft.name}
          disabled={props.disabled || presetLock}
          aria-invalid={props.fieldErrors.has("name") ? true : undefined}
          onChange={(event) =>
            props.onDraftChange({ ...draft, name: event.target.value })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("name")}`}
        />
        {props.fieldErrors.has("name") && (
          <p className="text-xs text-destructive">{t("error.nameRequired")}</p>
        )}
      </section>
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-model">
          {t("config.fieldModelConfig")}
        </Label>
        <select
          id="agent-model"
          value={draft.modelConfigId ?? ""}
          disabled={props.disabled}
          aria-invalid={
            props.fieldErrors.has("modelConfigId") ? true : undefined
          }
          onChange={(event) =>
            props.onDraftChange({
              ...draft,
              modelConfigId: event.target.value,
            })
          }
          className={`h-10 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("modelConfigId")}`}
        >
          <option value="">{t("config.modelDefault")}</option>
          {props.modelConfigs.map((config) => (
            <option key={config.id} value={config.id}>
              {config.name}
            </option>
          ))}
        </select>
        {props.fieldErrors.has("modelConfigId") && (
          <p className="text-xs text-destructive">
            {t("config.error.modelConfig")}
          </p>
        )}
      </section>
      <section className="flex flex-col gap-1">
        <Label className="text-xs text-muted-foreground" htmlFor="agent-prompt">
          {t("panel.prompt")}
        </Label>
        <textarea
          id="agent-prompt"
          rows={6}
          value={draft.systemPrompt}
          disabled={props.disabled || presetLock}
          onChange={(event) =>
            props.onDraftChange({ ...draft, systemPrompt: event.target.value })
          }
          className={`resize-y rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${fieldTone("systemPrompt")}`}
        />
      </section>

      <AgentToolsSection
        tools={props.tools}
        selectedToolIds={props.agentToolIds}
        groups={deriveToolGroups(props.tools)}
        selectedGroupKeys={deriveSelectedGroupKeys(
          deriveToolGroups(props.tools),
          props.agentToolIds,
        )}
        disabled={props.disabled || presetLock}
        onToggleTool={props.onToggleTool}
        onToggleGroup={(groupKey, checked) => {
          // 组级勾选展开为整组成员勾选(整组出现或整组缺席,随 agent 表单
          // 保存提交);非组成员不受影响
          const group = deriveToolGroups(props.tools).find(
            (item) => item.groupKey === groupKey,
          );
          if (group === undefined) return;
          for (const toolId of group.memberToolIds) {
            props.onToggleTool(toolId, checked);
          }
        }}
      />

      <section className="flex flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground">
          {t("config.sectionNormal")}
        </h3>
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3">
          {NORMAL_NUMBER_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1">
              <Label
                className="text-xs text-muted-foreground"
                htmlFor={field.id}
              >
                {t(`config.field.${field.key}`)}
              </Label>
              <input
                id={field.id}
                type="number"
                value={
                  field.group === "react"
                    ? chat.reactConfig[field.key]
                    : chat.contextConfig[field.key]
                }
                disabled={props.disabled || presetLock}
                aria-invalid={
                  props.fieldErrors.has(field.key) ? true : undefined
                }
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  if (field.group === "react") {
                    props.onDraftChange({
                      ...draft,
                      chatConfig: {
                        ...chat,
                        reactConfig: {
                          ...chat.reactConfig,
                          [field.key]: value,
                        },
                      },
                    });
                  } else {
                    patchContext({
                      [field.key]: value,
                    } as Partial<AgentContextConfigView>);
                  }
                }}
                className={`h-9 rounded-lg border bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${contextChanged(field.key) ? "border-primary" : "border-input"}`}
              />
              {props.fieldErrors.has(field.key) && (
                <p className="text-xs text-destructive">
                  {t(`config.error.${field.key}`)}
                </p>
              )}
            </div>
          ))}
          {NORMAL_BOOLEAN_FIELDS.map((field) => (
            <div
              key={field.key}
              className="flex items-center justify-between gap-2"
            >
              <Label
                className="text-xs text-muted-foreground"
                htmlFor={field.id}
              >
                {t(`config.field.${field.key}`)}
              </Label>
              <Switch
                id={field.id}
                checked={chat.contextConfig[field.key]}
                disabled={props.disabled || presetLock}
                onCheckedChange={(checked) =>
                  patchContext({
                    [field.key]: checked,
                  } as Partial<AgentContextConfigView>)
                }
              />
            </div>
          ))}
          <div className="flex flex-col gap-1">
            <Label
              className="text-xs text-muted-foreground"
              htmlFor="interruption-message"
            >
              {t("config.field.interruptionMessage")}
            </Label>
            <input
              id="interruption-message"
              value={chat.reactConfig.interruptionMessage}
              disabled={props.disabled || presetLock}
              onChange={(event) =>
                props.onDraftChange({
                  ...draft,
                  chatConfig: {
                    ...chat,
                    reactConfig: {
                      ...chat.reactConfig,
                      interruptionMessage: event.target.value,
                    },
                  },
                })
              }
              className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <Label
                className="text-xs text-muted-foreground"
                htmlFor="invitable"
              >
                {t("config.field.invitable")}
              </Label>
              <Switch
                id="invitable"
                checked={chat.inviteConfig.invitable}
                disabled={props.disabled || presetLock}
                onCheckedChange={(checked) =>
                  props.onDraftChange({
                    ...draft,
                    chatConfig: {
                      ...chat,
                      inviteConfig: {
                        ...chat.inviteConfig,
                        invitable: checked,
                      },
                    },
                  })
                }
              />
            </div>
            <textarea
              id="invite-description"
              rows={3}
              value={chat.inviteConfig.inviteDescription ?? ""}
              disabled={props.disabled || presetLock}
              placeholder={t("config.inviteDescriptionPlaceholder")}
              aria-invalid={
                props.fieldErrors.has("inviteDescription") ? true : undefined
              }
              onChange={(event) =>
                props.onDraftChange({
                  ...draft,
                  chatConfig: {
                    ...chat,
                    inviteConfig: {
                      ...chat.inviteConfig,
                      inviteDescription: event.target.value,
                    },
                  },
                })
              }
              className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
            />
            {props.fieldErrors.has("inviteDescription") && (
              <p className="text-xs text-destructive">
                {t("config.error.inviteDescription")}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <AgentDangerousConfig
          context={chat.contextConfig}
          stopOnReject={chat.reactConfig.stopOnReject}
          interruptionRaiseCancelledError={
            chat.reactConfig.interruptionRaiseCancelledError
          }
          modifiedFields={props.modifiedFields}
          fieldErrors={props.fieldErrors}
          disabled={props.disabled || presetLock}
          onChangeContext={patchContext}
          onChangeReact={(patch) =>
            props.onDraftChange({
              ...draft,
              chatConfig: {
                ...chat,
                reactConfig: { ...chat.reactConfig, ...patch },
              },
            })
          }
          onResetDefaults={() =>
            props.onDraftChange({
              ...draft,
              chatConfig: {
                ...chat,
                contextConfig: {
                  ...chat.contextConfig,
                  ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
                },
                reactConfig: {
                  ...chat.reactConfig,
                  stopOnReject:
                    AGENT_CHAT_CONFIG_DEFAULTS.reactConfig.stopOnReject,
                  interruptionRaiseCancelledError:
                    AGENT_CHAT_CONFIG_DEFAULTS.reactConfig
                      .interruptionRaiseCancelledError,
                },
              },
            })
          }
        />
      </section>
    </div>
  );
}
