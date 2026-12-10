"use client";

import { useState } from "react";
import { Copy, Download, Folder, Laptop, Link2, Play, Smartphone, Star } from "lucide-react";
import { KindIcon } from "@/components/kind-icon";
import { brokenImageRef, downloadUrl } from "@/components/items/api";
import { ItemMenu } from "@/components/items/item-menu";
import type { ItemActions } from "@/components/items/use-item-actions";
import { iconButtonClass } from "@/components/ui/button";
import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes, splitLinks, timeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

// 타임라인의 한 항목. 지금 보는 기기에서 보낸 건 오른쪽, 다른 기기에서 온 건 왼쪽.
export function Bubble({
  item,
  mine,
  fresh,
  actions,
  folderName,
}: {
  item: FileItem;
  mine: boolean;
  fresh: boolean;
  actions: ItemActions;
  /** 담긴 폴더 이름 (없으면 표시 안 함) */
  folderName?: string;
}) {
  const isNote = item.text !== null;
  const preview = isNote ? null : previewKind(item.name);
  const [thumbFailed, setThumbFailed] = useState(false);
  const showThumb = item.kind === "image" && !thumbFailed;
  const DeviceIcon = item.device === "mobile" ? Smartphone : Laptop;

  const body = isNote ? (
    <p className="whitespace-pre-wrap break-words px-3.5 py-2.5 text-body-s leading-relaxed [overflow-wrap:anywhere]">
      {splitLinks(item.text!).map((part, i) =>
        part.type === "link" ? (
          <a key={i} href={part.value} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
            {part.value}
          </a>
        ) : (
          part.value
        ),
      )}
    </p>
  ) : showThumb ? (
    <button type="button" onClick={() => actions.preview(item)} aria-label={`${item.name} 크게 보기`} className="block">
      {/* 크기를 고정해 사진이 늦게 떠도 목록이 밀리지 않게 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/files/${item.id}/thumb`}
        alt={item.name}
        loading="lazy"
        ref={brokenImageRef(() => setThumbFailed(true))}
        onError={() => setThumbFailed(true)}
        className="h-56 w-56 rounded-[inherit] object-cover sm:h-64 sm:w-64"
      />
    </button>
  ) : preview === "image" || preview === "video" || preview === "audio" ? (
    <button type="button" onClick={() => actions.preview(item)} className="block w-full text-left">
      <FileRow item={item} playable={preview !== "image"} />
    </button>
  ) : (
    // 그 외 파일은 누르면 바로 내려받기 (PDF·텍스트는 새 탭에서 열림)
    <a
      href={downloadUrl(item.id, preview === "tab")}
      {...(preview === "tab" ? { target: "_blank", rel: "noopener" } : { download: item.name })}
      className="block"
    >
      <FileRow item={item} />
    </a>
  );

  return (
    <div className={cn("group flex items-end gap-1.5", mine ? "flex-row-reverse" : "flex-row", fresh && "bubble-in")}>
      <div className={cn("flex min-w-0 max-w-[82%] flex-col sm:max-w-md", mine ? "items-end" : "items-start")}>
        <div
          className={cn(
            "min-w-0 max-w-full overflow-hidden rounded-[1.125rem] border",
            mine ? "rounded-br-md border-transparent bg-bubble" : "rounded-bl-md border-line bg-surface",
          )}
        >
          {body}
        </div>
        <p className="mt-1 flex items-center gap-1.5 px-1 font-mono text-micro text-text-4" suppressHydrationWarning>
          <DeviceIcon className="w-3 h-3" aria-label={item.device === "mobile" ? "폰에서" : "컴퓨터에서"} />
          {timeLabel(item.createdAt)}
          {showThumb && <span>· {formatBytes(item.size)}</span>}
          {item.starred && <Star className="w-3 h-3 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          {folderName && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <Folder className="w-3 h-3 shrink-0" aria-hidden />
              <span className="truncate">{folderName}</span>
            </span>
          )}
          {item.shareToken && (
            <span className="inline-flex items-center gap-1 text-accent">
              <Link2 className="w-3 h-3" aria-hidden />
              공유 중
            </span>
          )}
        </p>
      </div>

      {/* 빠른 동작: 글은 복사, 파일은 내려받기. 한 번만 누르면 되게 항상 보인다. */}
      <div className="mb-6 flex shrink-0 items-center">
        {isNote ? (
          <button type="button" aria-label="복사" title="복사" className={iconButtonClass} onClick={() => actions.copy(item)}>
            <Copy className="w-4 h-4" aria-hidden />
          </button>
        ) : (
          <a href={downloadUrl(item.id)} download={item.name} aria-label="내려받기" title="내려받기" className={iconButtonClass}>
            <Download className="w-4 h-4" aria-hidden />
          </a>
        )}
        <ItemMenu item={item} actions={actions} align={mine ? "end" : "start"} />
      </div>
    </div>
  );
}

function FileRow({ item, playable }: { item: FileItem; playable?: boolean }) {
  return (
    <span className="flex items-center gap-3 py-2.5 pl-2.5 pr-4">
      <span className="relative">
        <KindIcon kind={item.kind} />
        {playable && (
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-text text-app">
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 break-all text-body-s font-medium leading-snug text-text">{item.name}</span>
        <span className="mt-0.5 block font-mono text-micro text-text-3">{formatBytes(item.size)}</span>
      </span>
    </span>
  );
}
