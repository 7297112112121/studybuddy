"use client";

import type { GradingPointView } from "@/feature/practice/validation";

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 8.5L6.5 12L13 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

type GradingFeedbackCardProps = {
  tone: string;
  verdictLabel: string;
  points: GradingPointView[];
};

export default function GradingFeedbackCard({
  tone,
  verdictLabel,
  points,
}: GradingFeedbackCardProps) {
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-xl border bg-card px-6 py-4 animate-in fade-in slide-in-from-bottom-2 zoom-in-[0.98] duration-400 ease-out motion-reduce:animate-none ${tone}`}
      data-testid="practice-grading-feedback"
    >
      <div className="flex items-center gap-3 text-sm leading-6">
        <span className="font-semibold">{verdictLabel}</span>
      </div>
      <div className="flex flex-col gap-2">
        {points.map((point) => (
          <div
            key={point.pointText}
            className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-4 py-2 text-sm leading-6"
            data-testid="practice-grading-point"
          >
            {point.answered ? (
              <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-primary" />
            ) : (
              <CrossIcon className="mt-1 h-4 w-4 shrink-0 text-destructive" />
            )}
            <span
              className={point.answered ? "text-primary" : "text-foreground"}
            >
              {point.pointText}
            </span>
            <span className="flex-1 text-muted-foreground">
              {point.comment}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
