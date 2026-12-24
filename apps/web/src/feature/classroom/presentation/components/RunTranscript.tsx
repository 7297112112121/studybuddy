"use client";

import type { ClassroomTranscriptItem } from "@/feature/classroom/validation";

type RunTranscriptProps = {
  transcript: ClassroomTranscriptItem[];
};

export default function RunTranscript({ transcript }: RunTranscriptProps) {
  return (
    <div
      data-testid="run-transcript"
      className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-sm text-foreground"
    >
      {transcript.map((item, index) =>
        item.kind === "input" ? (
          <div
            key={index}
            data-testid="transcript-input"
            className="text-muted-foreground"
          >
            {`> ${item.text}`}
          </div>
        ) : item.kind === "output" ? (
          <div key={index} data-testid="transcript-output">
            {item.text}
          </div>
        ) : (
          <div
            key={index}
            data-testid="transcript-error"
            className="text-destructive"
          >
            {item.text}
          </div>
        ),
      )}
    </div>
  );
}
