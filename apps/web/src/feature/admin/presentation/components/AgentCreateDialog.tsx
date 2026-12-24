"use client";

/**
 * agent 新建弹窗(AXY-31 骨架):一步填全——名称必填,系统提示词与模型
 * 绑定可选(提示词留空走框架出厂默认;模型绑定留空进入未发布态,发布前
 * 必须经模型配置页绑定,BR-4);对话配置不进新建表单(留空=框架默认值,
 * 调优走既有编辑表单)。提交经 onSubmit 上抛,弹窗开合受控,本件不持
 * 业务状态与请求。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import type { AdminAgentCreateInput } from "@/feature/admin/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type AgentCreateDialogProps = {
  open: boolean;
  /** 平台模型配置清单(绑定模型下拉源)。 */
  modelConfigs: ModelConfigView[];
  /** 创建请求在途:确认钮禁用防双发。 */
  creating: boolean;
  /** 创建失败标记:弹窗内呈现失败条。 */
  createError: boolean;
  onSubmit: (input: AdminAgentCreateInput) => void;
  onCancel: () => void;
};

export default function AgentCreateDialog(props: AgentCreateDialogProps) {
  const t = useTranslations("admin");
  const [name, setName] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [modelConfigId, setModelConfigId] = useState("");

  const reset = () => {
    setName("");
    setSystemPrompt("");
    setModelConfigId("");
  };

  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          reset();
          props.onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{t("create.title")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("create.description")}
        </AlertDialogDescription>
        <div className="flex flex-col gap-3 py-2">
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="agent-create-name"
            >
              {t("create.nameLabel")}
            </label>
            <input
              id="agent-create-name"
              value={name}
              maxLength={50}
              onChange={(event) => setName(event.target.value)}
              className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="agent-create-prompt"
            >
              {t("create.promptLabel")}
            </label>
            <textarea
              id="agent-create-prompt"
              rows={4}
              value={systemPrompt}
              onChange={(event) => setSystemPrompt(event.target.value)}
              placeholder={t("create.promptPlaceholder")}
              className="resize-y rounded-lg border border-input bg-muted/60 p-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("create.promptHint")}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="agent-create-model"
            >
              {t("create.modelLabel")}
            </label>
            <select
              id="agent-create-model"
              value={modelConfigId}
              onChange={(event) => setModelConfigId(event.target.value)}
              className="h-9 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("create.modelPlaceholder")}</option>
              {props.modelConfigs.map((config) => (
                <option key={config.id} value={config.id}>
                  {config.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              {t("create.modelHint")}
            </p>
          </div>
          {props.createError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("create.failed")}</span>
            </div>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("panel.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={props.creating || name.trim().length === 0}
            onClick={() =>
              props.onSubmit({
                name: name.trim(),
                systemPrompt:
                  systemPrompt.trim() === "" ? undefined : systemPrompt.trim(),
                modelConfigId: modelConfigId === "" ? undefined : modelConfigId,
              })
            }
          >
            {t("create.submit")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
