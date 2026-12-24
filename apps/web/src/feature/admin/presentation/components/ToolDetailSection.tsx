"use client";

import { useTranslations } from "next-intl";

import {
  TOOL_CATEGORY_INTERNAL,
  type AdminToolView,
} from "@/feature/tool/validation";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

import type { ToolCredentialFieldsProps } from "./ToolCredentialFields";
import ToolBasicFields from "./ToolBasicFields";
import ToolFormFooter from "./ToolFormFooter";
import ToolHttpFields from "./ToolHttpFields";
import ToolReadonlyDetail from "./ToolReadonlyDetail";
import ToolStdioFields from "./ToolStdioFields";

type ToolDetailSectionProps = {
  selected: AdminToolView | null;
  draft: ToolDraft | null;
  fieldErrors: ReadonlySet<string>;
  saveError: boolean;
  isNew: boolean;
  toggling: boolean;
  onDraftChange: (draft: ToolDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onToggle: (tool: AdminToolView, enabled: boolean) => void;
  credential?: ToolCredentialFieldsProps | null;
};

export default function ToolDetailSection({
  selected,
  draft,
  fieldErrors,
  saveError,
  isNew,
  toggling,
  onDraftChange,
  onSave,
  onDiscard,
  onToggle,
  credential,
}: ToolDetailSectionProps) {
  const t = useTranslations("admin");

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {selected?.category === TOOL_CATEGORY_INTERNAL ? (
        <ToolReadonlyDetail
          tool={selected}
          toggling={toggling}
          onToggle={onToggle}
          credential={credential}
        />
      ) : draft == null ? (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          {t("tools.emptyDetail")}
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            <ToolBasicFields
              draft={draft}
              fieldErrors={fieldErrors}
              onDraftChange={onDraftChange}
            />
            {draft.transport === "streamable_http" ? (
              <ToolHttpFields
                draft={draft}
                fieldErrors={fieldErrors}
                onDraftChange={onDraftChange}
              />
            ) : (
              <ToolStdioFields
                draft={draft}
                fieldErrors={fieldErrors}
                onDraftChange={onDraftChange}
              />
            )}
            {isNew && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                {t("tools.newDisabledHint")}
              </p>
            )}
          </div>
          <ToolFormFooter
            isNew={isNew}
            selected={selected}
            saveError={saveError}
            toggling={toggling}
            onSave={onSave}
            onDiscard={onDiscard}
            onToggle={onToggle}
          />
        </>
      )}
    </section>
  );
}
