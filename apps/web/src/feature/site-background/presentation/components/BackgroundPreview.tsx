"use client";

import { useTranslations } from "next-intl";

import AppBackground from "@/feature/site-background/presentation/components/AppBackground";
import type { BackgroundCandidate } from "@/config/background";

type BackgroundPreviewProps = {
  candidate: BackgroundCandidate;
  animationEnabled: boolean;
};

export default function BackgroundPreview({
  candidate,
  animationEnabled,
}: BackgroundPreviewProps) {
  const t = useTranslations("admin.background");

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <p className="px-4 pt-3 text-xs text-muted-foreground">
        {t("previewLabel")}
      </p>
      <div className="min-h-0 flex-1 p-4 pt-2">
        <div
          aria-hidden="true"
          data-testid="background-preview"
          className="pointer-events-none relative h-full w-full overflow-hidden rounded-xl border border-border"
          style={{ transform: "translateZ(0)" }}
        >
          <AppBackground
            candidate={candidate}
            animationEnabled={animationEnabled}
          />
        </div>
      </div>
    </section>
  );
}
