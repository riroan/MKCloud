import type { LucideIcon } from "lucide-react";

/** 보여줄 게 없을 때 — 왜 비었는지와 다음에 할 일 */
export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <span aria-hidden className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-elevated text-text-3">
        <Icon className="h-6 w-6" />
      </span>
      <p className="text-title font-semibold">{title}</p>
      {children && <p className="max-w-xs text-balance text-body-s text-text-3">{children}</p>}
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
