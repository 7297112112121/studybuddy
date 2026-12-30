"use client";

import { useTranslations } from "next-intl";

import AppBackground from "@/feature/site-background/presentation/components/AppBackground";
import type { BackgroundCandidate } from "@/config/background";

type BackgroundCandidateListProps = {
  candidates: readonly BackgroundCandidate[];
  animatedCandidates: readonly BackgroundCandidate[];
  currentCandidate: BackgroundCandidate;
  selectedCandidate: BackgroundCandidate;
  onSelect: (candidate: BackgroundCandidate) => void;
};

export default function BackgroundCandidateList({
  candidates,
  animatedCandidates,
  currentCandidate,
  selectedCandidate,
  onSelect,
}: BackgroundCandidateListProps) {
  const t = useTranslations("admin.background");

  return (
    <aside
      data-testid="background-list"
      className="flex w-[280px] shrink-0 flex-col overflow-y-auto border-r border-border"
    >
      <div className="flex flex-1 flex-col gap-4 p-4">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <div
          role="group"
          aria-label={t("candidateLabel")}
          className="flex flex-col gap-3"
        >
          {candidates.map((candidate) => {
            const current = currentCandidate === candidate;
            const selected = selectedCandidate === candidate;
            const animated = animatedCandidates.some(
              (key) => key === candidate,
            );
            return (
              <button
                key={candidate}
                type="button"
                data-testid={`candidate-${candidate}`}
                aria-pressed={selected}
                onClick={() => onSelect(candidate)}
                className={`overflow-hidden rounded-xl border text-left transition-colors ${
                  selected
                    ? "border-primary ring-2 ring-primary"
                    : "border-border hover:border-primary/50"
                }`}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none relative h-28 w-full"
                  style={{ transform: "translateZ(0)" }}
                >
                  <AppBackground
                    candidate={candidate}
                    animationEnabled={false}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium">
                      {t(candidate)}
                    </span>
                    <span
                      data-testid={`candidate-animation-${candidate}`}
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        animated
                          ? "bg-primary/10 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {animated
                        ? t("animationBadgeOn")
                        : t("animationBadgeOff")}
                    </span>
                  </span>
                  {current && (
                    <span
                      data-testid={`candidate-current-${candidate}`}
                      className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
                    >
                      {t("currentBadge")}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
