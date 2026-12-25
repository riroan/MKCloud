"use client";

import { useEffect, useState } from "react";
import { RotateCw, X } from "lucide-react";
import type { PendingNote } from "./outbox";
import { KindIcon } from "@/components/kind-icon";
import { uploadPreview } from "@/components/items/local-previews";
import type { Upload } from "@/components/items/use-uploads";
import { iconButtonClass } from "@/components/ui/button";
import { fileKind } from "@/lib/file-kind";
import { wideTiles } from "@/lib/chat-runs";
import { TEXT_MAX } from "@/lib/note";
import { formatBytes, formatEta } from "@/lib/format";
import { cn } from "@/lib/utils";

// 아직 서버에 닿지 않은 글 — 보내자마자 말풍선으로 보이고, 실패하면 그 자리에서 다시 보내거나 지운다.
export function PendingBubble({ note, onRetry, onDiscard }: { note: PendingNote; onRetry: () => void; onDiscard: () => void }) {
  const failed = note.status === "failed";
  return (
    <div className="bubble-in mt-1 flex flex-col items-end">
      <div className="flex w-full flex-row-reverse items-end gap-1.5">
        <div className={cn("min-w-0 max-w-[82%] rounded-[1.125rem] rounded-br-md bg-bubble px-3.5 py-2.5 transition-opacity sm:max-w-md", !failed && "opacity-70")}>
          <p className="line-clamp-[12] whitespace-pre-wrap break-words text-body-s leading-relaxed [overflow-wrap:anywhere]">{note.text}</p>
        </div>
        {failed && (
          <div className="mb-1.5 flex shrink-0 items-center">
            <button type="button" aria-label="다시 보내기" title="다시 보내기" className={iconButtonClass} onClick={onRetry}>
              <RotateCw className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" aria-label="보내지 않고 지우기" title="보내지 않고 지우기" className={iconButtonClass} onClick={onDiscard}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
      <p role="status" className={cn("mt-1 px-1 text-micro", failed ? "text-danger" : "text-text-4")}>
        {!failed
          ? "보내는 중…"
          : note.rejected === "quota_exceeded"
            ? "저장 공간이 부족해서 못 보냈어"
            : note.rejected
              ? note.text.length > TEXT_MAX
                ? "글이 너무 길어 — 파일로 보내줘"
                : "보내지 못했어"
              : "보내지 못했어 — 연결되면 다시 보낼게"}
      </p>
    </div>
  );
}

const statusText = (u: Upload) =>
  u.status === "error"
    ? u.error
    : u.status === "queued"
      ? `대기 중 · ${formatBytes(u.size)}`
      : u.status === "waiting"
        ? `연결을 기다리는 중 · ${Math.round(u.progress * 100)}%`
        : `${Math.round(u.progress * 100)}% · ${formatBytes(u.size)}${u.eta && u.eta >= 5 ? ` · ${formatEta(u.eta)} 남음` : ""}`;

const MAX_TILES = 9; // 앨범과 같게

type Handlers = { onRetry: (key: number) => void; onCancel: (key: number) => void };

// 올라가는 중인 것들. 사진은 올라가는 동안에도 그림으로 (여러 장이면 바둑판), 나머지는 이름과 진행 막대로.
export function OutgoingUploads({ uploads, ...handlers }: { uploads: Upload[] } & Handlers) {
  // 실패한 것은 가려지지 않게 앞으로
  const photos = uploads.filter((u) => u.photo).sort((a, b) => Number(b.status === "error") - Number(a.status === "error"));
  const others = uploads.filter((u) => !u.photo);
  const failed = photos.find((u) => u.status === "error");
  const tiles = photos.slice(0, MAX_TILES);
  const more = photos.length - tiles.length;
  return (
    <>
      {photos.length > 0 && (
        <div className="bubble-in mt-4 flex flex-col items-end self-end">
          <ul className={cn("grid max-w-[calc(100vw-6.5rem)] grid-cols-6 gap-0.5 overflow-hidden rounded-[1.125rem] rounded-br-md", photos.length === 1 ? "w-56" : "w-64")}>
            {tiles.map((u, i) => (
              // 다 올라간 뒤의 앨범과 같은 배치 — 넘어갈 때 자리가 바뀌지 않게
              <PhotoTile
                key={u.key}
                span={tiles.length === 1 ? 6 : i < wideTiles(tiles.length) ? 3 : 2}
                more={i === tiles.length - 1 ? more : 0}
                upload={u}
                {...handlers}
              />
            ))}
          </ul>
          {/* 실패한 사진은 눌러서 다시 보내므로, 그만두는 길은 여기 */}
          {(photos.length > 1 || failed) && (
            <p className={cn("mt-1 flex items-center gap-3 px-1 text-micro tabular-nums", failed ? "text-danger" : "text-text-4")}>
              {failed ? failed.error : `${photos.length}장 남음`}
              <button
                type="button"
                className="tap-target font-semibold text-text-2 hover:text-text"
                onClick={() => photos.forEach((u) => (!failed || u.status === "error") && handlers.onCancel(u.key))}
              >
                {failed ? "보내지 않기" : "모두 취소"}
              </button>
              {photos.filter((u) => u.status === "error").length > 1 && (
                <button
                  type="button"
                  className="tap-target font-semibold text-text-2 hover:text-text"
                  onClick={() => photos.forEach((u) => u.status === "error" && handlers.onRetry(u.key))}
                >
                  모두 다시
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {others.map((u) => (
        <div key={u.key} className="bubble-in mt-1 flex flex-row-reverse items-end gap-1.5">
          <div className="w-72 max-w-[82%] overflow-hidden rounded-[1.125rem] rounded-br-md bg-bubble">
            <div className="flex items-center gap-3 py-2.5 pl-2.5 pr-4">
              <KindIcon kind={fileKind(u.name)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-s font-medium">{u.name}</p>
                <p className={cn("mt-0.5 text-micro tabular-nums", u.status === "error" ? "text-danger" : "text-text-3")}>{statusText(u)}</p>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label={`${u.name} 보내는 중`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(u.progress * 100)}
              className="h-1 bg-black/20"
            >
              <div
                className={cn("h-full origin-left transition-transform duration-200", u.status === "error" ? "bg-danger" : "bg-accent")}
                style={{ transform: `scaleX(${u.status === "error" ? 1 : u.progress})` }}
              />
            </div>
          </div>
          <div className="mb-1 flex items-center">
            {u.status === "error" && (
              <button type="button" aria-label="다시 보내기" title="다시 보내기" className={iconButtonClass} onClick={() => handlers.onRetry(u.key)}>
                <RotateCw className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" aria-label="취소" title="취소" className={iconButtonClass} onClick={() => handlers.onCancel(u.key)}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

const RING = 2 * Math.PI * 15;

function PhotoTile({ upload: u, span, more, onRetry, onCancel }: { upload: Upload; span: 2 | 3 | 6; more: number } & Handlers) {
  // undefined = 만드는 중, null = 브라우저가 못 여는 사진(크롬에서 HEIC 등) → 아이콘
  const [src, setSrc] = useState<string | null>();
  const { photo } = u;
  useEffect(() => {
    let shown = true;
    if (photo) void uploadPreview(photo).then((url) => shown && setSrc(url));
    return () => {
      shown = false;
    };
  }, [photo]);
  const error = u.status === "error";
  return (
    <li className={cn("relative bg-elevated", span === 6 ? "col-span-6 aspect-square" : span === 3 ? "col-span-3 aspect-[4/3]" : "col-span-2 aspect-square")}>
      {src === null ? (
        <span className="flex h-full items-center justify-center">
          <KindIcon kind="image" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
      )}
      {more > 0 ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-heading font-semibold text-white">+{more}</span>
      ) : (
        <button
          type="button"
          role="progressbar"
          aria-label={error ? `${u.name} 다시 보내기 (${u.error})` : `${u.name} 보내는 중 — 누르면 취소`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(u.progress * 100)}
          title={error ? "다시 보내기" : "취소"}
          className="absolute inset-0 flex items-center justify-center text-white"
          onClick={() => (error ? onRetry(u.key) : onCancel(u.key))}
        >
          <span className={cn("relative flex h-10 w-10 items-center justify-center rounded-full", error ? "bg-danger text-black" : "bg-black/55")}>
            {error ? <RotateCw className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
            {!error && (
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - Math.max(0.03, u.progress))}
                  className="transition-[stroke-dashoffset] duration-200"
                />
              </svg>
            )}
          </span>
        </button>
      )}
    </li>
  );
}
