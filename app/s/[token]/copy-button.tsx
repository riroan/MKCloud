"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/components/items/clipboard";

/** 공유받은 글은 파일로 받기보다 복사할 일이 많다 */
export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "failed">("idle");
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        setState((await copyText(text)) ? "ok" : "failed");
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      {state === "ok" ? <Check className="w-5 h-5" aria-hidden /> : <Copy className="w-5 h-5" aria-hidden />}
      <span aria-live="polite">{state === "ok" ? "복사했어" : state === "failed" ? "복사하지 못했어" : "글 복사"}</span>
    </button>
  );
}
