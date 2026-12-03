"use client";

/**
 * Agent 管理面板(admin-agent-manager 条目落地):主从双栏——主栏创建
 * 按钮与 agent 列表,从栏名称与系统提示词就地编辑(编辑器常驻可输入,
 * 不因输入自动切视图),修改后经「对比」手动切并排双栏差异(左修改前
 * destructive 底、右修改后 primary 底);props 驱动的展示面,列表/草稿/
 * 保存状态归调用方。
 */
import { Fragment, useState } from "react";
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

export type AdminAgentItem = {
  id: string;
  name: string;
  systemPrompt: string;
  createdAt: string;
  editable: boolean;
};

type DiffRow = {
  before: string | null;
  after: string | null;
  changed: boolean;
};

/** LCS 行级对齐:未变行两列成对,删除行仅左列有值,新增行仅右列有值;
 *  公共子序列经动态规划回溯,行序错位不产生假阳性变更标。 */
function diffLines(before: string, after: string): DiffRow[] {
  const left = before.split("\n");
  const right = after.split("\n");
  const lcs: number[][] = Array.from({ length: left.length + 1 }, () =>
    new Array<number>(right.length + 1).fill(0),
  );
  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      lcs[i][j] =
        left[i] === right[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      rows.push({ before: left[i], after: right[j], changed: false });
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      rows.push({ before: left[i], after: null, changed: true });
      i += 1;
    } else {
      rows.push({ before: null, after: right[j], changed: true });
      j += 1;
    }
  }
  while (i < left.length) {
    rows.push({ before: left[i], after: null, changed: true });
    i += 1;
  }
  while (j < right.length) {
    rows.push({ before: null, after: right[j], changed: true });
    j += 1;
  }
  return rows;
}

type AgentManagerPanelProps = {
  agents: AdminAgentItem[];
  selectedId: string | null;
  draftName: string;
  draftPrompt: string;
  saveError: boolean;
  /** 删除进行中:确认层确认钮禁用防双发。 */
  deleting: boolean;
  /** 删除失败:呈现失败条。 */
  deleteError: boolean;
  nameError: boolean;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onNameChange: (value: string) => void;
  onPromptChange: (value: string) => void;
  onSave: () => void;
  onDiscard: () => void;
  /** 删除当前选中项(确认层确认后触发,store 落定)。 */
  onDelete: () => void;
  onRetry: () => void;
};

export default function AgentManagerPanel(props: AgentManagerPanelProps) {
  const t = useTranslations("admin");
  const selected =
    props.agents.find((agent) => agent.id === props.selectedId) ?? null;
  const modified =
    selected != null && props.draftPrompt !== selected.systemPrompt;
  // 对比视图按「正在对比的项 id」记录:换选其他项或草稿还原(modified
  // 消失)都令 showDiff 落空,自动收起回编辑器,无需 effect 重置。
  const [comparingId, setComparingId] = useState<string | null>(null);
  const showDiff = comparingId === props.selectedId && modified;
  // 删除确认层开合:模态挡住清单无换选路径,确认/取消即收;选中项移除时
  // 确认层随编辑区一并消失,无残留。
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
        <div className="p-4">
          <button
            type="button"
            onClick={props.onCreate}
            className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            {t("panel.create")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          {props.loadError ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span aria-hidden>⚠</span>
                <span>{t("panel.loadFailed")}</span>
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                >
                  {t("panel.retry")}
                </button>
              </div>
            </div>
          ) : props.agents.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("panel.emptyList")}
            </p>
          ) : (
            props.agents.map((agent) => {
              const active = agent.id === props.selectedId;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => props.onSelect(agent.id)}
                  className={`flex w-full flex-col gap-1 border-l-2 px-4 py-2.5 text-left transition-colors ${
                    active
                      ? "border-primary bg-accent"
                      : "border-transparent hover:bg-muted active:bg-accent"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{agent.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        agent.editable
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {agent.editable ? t("panel.editable") : t("panel.readonly")}
                    </span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t("panel.createdAt", { time: agent.createdAt })}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        {selected == null ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("panel.emptyDetail")}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5 p-4 pb-2">
              <label className="text-xs text-muted-foreground" htmlFor="agent-name">
                {t("panel.name")}
              </label>
              {selected.editable ? (
                <div className="flex flex-col gap-1">
                  <input
                    id="agent-name"
                    value={props.draftName}
                    onChange={(event) => props.onNameChange(event.target.value)}
                    aria-invalid={props.nameError ? true : undefined}
                    className="h-10 rounded-lg border border-input bg-muted/60 px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  {props.nameError && (
                    <p className="text-xs text-destructive">
                      {t("error.nameRequired")}
                    </p>
                  )}
                </div>
              ) : (
                <p className="flex h-10 items-center text-sm">{selected.name}</p>
              )}
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 px-4">
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted-foreground" htmlFor="agent-prompt">
                  {t("panel.prompt")}
                </label>
                {modified && (
                  <button
                    type="button"
                    onClick={() => setComparingId(showDiff ? null : props.selectedId)}
                    className="text-xs text-primary transition-colors hover:underline"
                  >
                    {showDiff ? t("panel.backToEdit") : t("panel.compare")}
                  </button>
                )}
              </div>
              {showDiff ? (
                <div>
                  <div className="mb-1 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                    <span>{t("panel.diffBefore")}</span>
                    <span>{t("panel.diffAfter")}</span>
                  </div>
                  <div className="h-64 overflow-y-auto rounded-lg border border-border bg-background/60">
                    <div className="grid grid-cols-2 gap-2 p-2 font-mono text-xs leading-5">
                      {diffLines(selected.systemPrompt, props.draftPrompt).map(
                        (row, index) => (
                          <Fragment key={`diff-${index}`}>
                            <div
                              className={`whitespace-pre-wrap rounded px-2 ${
                                row.changed
                                  ? "bg-destructive/15 text-destructive"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {row.before ?? ""}
                            </div>
                            <div
                              className={`whitespace-pre-wrap rounded px-2 ${
                                row.changed
                                  ? "bg-primary/15 text-primary"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {row.after ?? ""}
                            </div>
                          </Fragment>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              ) : selected.editable ? (
                <textarea
                  id="agent-prompt"
                  value={props.draftPrompt}
                  placeholder={t("panel.promptPlaceholder")}
                  onChange={(event) => props.onPromptChange(event.target.value)}
                  className="min-h-0 flex-1 resize-none rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
              ) : (
                <textarea
                  id="agent-prompt"
                  value={props.draftPrompt}
                  disabled
                  className="min-h-0 flex-1 cursor-not-allowed resize-none rounded-lg border border-input bg-muted/60 p-3 font-mono text-xs leading-5 opacity-40"
                />
              )}
            </div>
            {selected.editable && (
              <div className="flex flex-col gap-2 px-4 pb-4 pt-4">
                {props.saveError && (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("panel.saveFailed")}</span>
                  </div>
                )}
                {props.deleteError && (
                  <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <span aria-hidden>⚠</span>
                    <span>{t("panel.deleteFailed")}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={props.onSave}
                    className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                  >
                    {t("panel.save")}
                  </button>
                  <button
                    type="button"
                    onClick={props.onDiscard}
                    className="h-9 rounded-lg border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
                  >
                    {t("panel.discard")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="h-9 rounded-lg border border-destructive/50 px-4 text-sm text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/15"
                  >
                    {t("panel.delete")}
                  </button>
                </div>
                <AlertDialog
                  open={confirmingDelete}
                  onOpenChange={(nextOpen) =>
                    !nextOpen && setConfirmingDelete(false)
                  }
                >
                  <AlertDialogContent>
                    <AlertDialogTitle>
                      {t("panel.deleteConfirmTitle")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("panel.deleteConfirmDesc", { name: selected.name })}
                    </AlertDialogDescription>
                    <AlertDialogFooter>
                      <AlertDialogCancel
                        onClick={() => setConfirmingDelete(false)}
                      >
                        {t("panel.cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        disabled={props.deleting}
                        onClick={() => {
                          setConfirmingDelete(false);
                          props.onDelete();
                        }}
                      >
                        {t("panel.delete")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
            {!selected.editable && <div className="pb-4" />}
          </>
        )}
      </section>
    </div>
  );
}
