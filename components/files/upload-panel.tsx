"use client";

import { useState } from "react";
import { ChevronDown, RotateCw, X } from "lucide-react";
import type { Upload } from "@/components/items/use-uploads";
import { iconButtonClass } from "@/components/ui/button";
import { formatBytes, formatEta } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * 파일 화면 구석의 "올리는 중". 폰에서는 목록이 화면의 3분의 1을 덮어서 한 줄로 접어 두고, 실패한 게 있으면 펼친다.
 * raised: 아래에 선택 막대가 떠 있다 — 폭이 좁으면 겹치므로 그 위로 비켜 준다.
 */
export function UploadPanel({ uploads, raised, onRetry, onCancel }: { uploads: Upload[]; raised: boolean; onRetry: (key: number) => void; onCancel: (key: number) => void }) {
  // 올리기를 시작해야 뜨므로 서버에서 그려지는 일이 없다
  const [phone] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const failed = uploads.filter((u) => u.status === "error").length;
  const going = uploads.length - failed;
  const open = toggled ?? (!phone || failed > 0);
  const left = uploads.reduce((sum, u) => (u.status === "error" ? sum : sum + u.size * (1 - u.progress)), 0);
  return (
    <div
      className={cn(
        "fixed right-[max(1rem,env(safe-area-inset-right))] z-30 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-line-2 bg-overlay shadow-float",
        raised ? "bottom-20 xl:bottom-4" : "bottom-4",
      )}
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <button type="button" aria-expanded={open} onClick={() => setToggled(!open)} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-caption font-semibold hover:bg-elevated">
        <span className="min-w-0 flex-1 truncate tabular-nums">
          {going > 0 && `올리는 중 ${going}개`}
          {going > 0 && <span className="font-normal text-text-3"> · {formatBytes(Math.round(left))} 남음</span>}
          {failed > 0 && <span className="text-danger">{going > 0 && " · "}실패 {failed}개</span>}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-text-3 transition-transform", !open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul className="max-h-48 overflow-y-auto border-t border-line">
          {failed > 1 && (
            <li>
              <button
                type="button"
                className="flex min-h-10 w-full items-center gap-2 px-3 text-caption font-semibold text-accent hover:bg-elevated"
                onClick={() => uploads.forEach((u) => u.status === "error" && onRetry(u.key))}
              >
                <RotateCw className="w-4 h-4" aria-hidden />
                실패한 {failed}개 모두 다시 올리기
              </button>
            </li>
          )}
          {uploads.map((u) => (
            <li key={u.key} className="relative flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-caption">{u.name}</p>
                <p className={cn("text-micro tabular-nums", u.status === "error" ? "text-danger" : "text-text-3")}>
                  {u.status === "error"
                    ? u.error
                    : u.status === "queued"
                      ? "대기 중"
                      : u.status === "waiting"
                        ? `연결을 기다리는 중 ${Math.round(u.progress * 100)}%`
                        : `${Math.round(u.progress * 100)}%`}{" "}
                  · {formatBytes(u.size)}
                  {u.status === "uploading" && u.eta && u.eta >= 5 ? ` · ${formatEta(u.eta)} 남음` : ""}
                </p>
              </div>
              {u.status === "error" && (
                <button type="button" aria-label="다시 올리기" className={iconButtonClass} onClick={() => onRetry(u.key)}>
                  <RotateCw className="w-4 h-4" aria-hidden />
                </button>
              )}
              <button type="button" aria-label="취소" className={iconButtonClass} onClick={() => onCancel(u.key)}>
                <X className="w-4 h-4" aria-hidden />
              </button>
              <div
                role="progressbar"
                aria-label={`${u.name} 올리는 중`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(u.progress * 100)}
                className="absolute inset-x-0 bottom-0 h-0.5 bg-black/20"
              >
                <div className={cn("h-full", u.status === "error" ? "bg-danger" : "bg-accent")} style={{ width: `${u.progress * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
