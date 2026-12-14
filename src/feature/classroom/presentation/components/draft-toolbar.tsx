"use client";

/**
 * 草稿工具条:语言选择器+保存按钮+轻量错误标记(非弹窗);状态经 props
 * 注入,回调上抛,无自持状态(组件设计方法)。
 */
import { useTranslations } from "next-intl";

import {
  CLASSROOM_LANGUAGES,
  type ClassroomLanguage,
} from "@/feature/classroom/validation";

interface DraftToolbarProps {
  /** 当前语言档位(选中态判定)。 */
  language: ClassroomLanguage;
  /** in-flight 保存标记:保存中按钮禁用。 */
  saving: boolean;
  /** 运行进行中标记:运行期间禁用重复发起(同份单飞)。 */
  running: boolean;
  /** 轻量错误标记语义:save/limit 呈现 role=alert 标记,null 无。 */
  lastError: "save" | "limit" | null;
  /** 语言切换回调(携带所选档位)。 */
  onLanguageChange: (language: ClassroomLanguage) => void;
  /** 手动保存回调(绕过防抖即时触发)。 */
  onSave: () => void;
  /** 运行回调(按当前编辑器内容快照发起)。 */
  onRun: () => void;
}

/** 档位展示词汇:语言包官方名,非 i18n 词汇(语言名自标识)。 */
const LANGUAGE_LABELS: Record<ClassroomLanguage, string> = {
  python: "Python",
  javascript: "JavaScript",
  java: "Java",
  cpp: "C++",
};

export function DraftToolbar({
  language,
  saving,
  running,
  lastError,
  onLanguageChange,
  onSave,
  onRun,
}: DraftToolbarProps) {
  const t = useTranslations("classroom.toolbar");

  return (
    <div
      className="flex items-center gap-3 border-b border-border px-4 py-2"
      data-testid="draft-toolbar"
      role="toolbar"
      aria-label={t("label")}
    >
      <span className="text-sm text-muted-foreground">
        {t("languageLabel")}
      </span>
      <div
        aria-label={t("languageLabel")}
        className="flex items-center gap-1"
        role="listbox"
      >
        {CLASSROOM_LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            role="option"
            aria-selected={lang === language}
            data-testid={`language-option-${lang}`}
            onClick={() => onLanguageChange(lang)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              lang === language
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            }`}
          >
            {LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-3">
        <button
          type="button"
          data-testid="draft-run-button"
          onClick={onRun}
          disabled={running}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? t("running") : t("run")}
        </button>
        {lastError ? (
          <span
            data-testid="draft-error-marker"
            role="alert"
            className="text-sm text-destructive"
          >
            {lastError === "limit" ? t("errorLimit") : t("errorSave")}
          </span>
        ) : null}
        <button
          type="button"
          data-testid="draft-save-button"
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("saving") : t("save")}
        </button>
      </div>
    </div>
  );
}
