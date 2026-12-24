"use client";

import { useTranslations } from "next-intl";

import { BUSINESSES, type BusinessKey } from "./useBusinessAssignPanel";

type BusinessListColumnProps = {
  selectedBusiness: BusinessKey;
  onSelect: (business: BusinessKey) => void;
};

export default function BusinessListColumn({
  selectedBusiness,
  onSelect,
}: BusinessListColumnProps) {
  const t = useTranslations("admin.gradingBinding");

  return (
    <aside className="flex w-[240px] shrink-0 flex-col border-r border-border">
      <div className="border-b border-border px-4 py-3 text-sm font-semibold">
        {t("businessList")}
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {BUSINESSES.map((key) => (
          <button
            key={key}
            type="button"
            data-testid={`business-item-${key}`}
            onClick={() => onSelect(key)}
            className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
              selectedBusiness === key
                ? "border-primary bg-accent"
                : "border-transparent hover:bg-muted"
            }`}
          >
            {t("businessName")}
          </button>
        ))}
      </div>
    </aside>
  );
}
