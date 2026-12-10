import { cn } from "@/lib/utils";

export function BrandMark({ className, compact }: { className?: string; /** 좁은 화면에서는 구름만 */ compact?: boolean }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 24 24" className="w-[1.3em] h-[1.3em] text-accent" aria-hidden>
        <path
          d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.25 18.5H7Z"
          fill="currentColor"
        />
      </svg>
      <span className={cn(compact && "hidden sm:inline")}>MKCloud</span>
    </span>
  );
}
