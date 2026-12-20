"use client";

import { useState } from "react";

export function useRunOutputPanel(onSubmitInput?: (text: string) => void) {
  const [draft, setDraft] = useState("");

  const submitDraft = () => {
    onSubmitInput?.(draft);
    setDraft("");
  };

  return { draft, setDraft, submitDraft };
}
