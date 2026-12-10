import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 24 24" className="w-[1.3em] h-[1.3em] text-accent" aria-hidden>
        <path
          d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.25 18.5H7Z"
          fill="currentColor"
        />
      </svg>
      MKCloud
    </span>
  );
}
