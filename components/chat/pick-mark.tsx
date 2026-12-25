import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** 고르는 중에만 보이는 동그라미 (globals.css .pick-mark). 누르면 타임라인이 받아서 고른다 (use-pick.ts) */
export function PickMark({ on, label, className }: { on: boolean; label: string; className?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={`${label} 선택`} className={cn("pick-mark", className)}>
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
    </button>
  );
}
