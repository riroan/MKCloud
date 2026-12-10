"use client";

import { useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Link2,
  Link2Off,
  MoreHorizontal,
  Pencil,
  Play,
  Smartphone,
  Trash2,
} from "lucide-react";
import { KindIcon } from "@/components/kind-icon";
import { iconButtonClass } from "@/components/ui/button";
import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes, splitLinks, timeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BubbleActions = {
  copy: (item: FileItem) => void;
  preview: (item: FileItem) => void;
  rename: (item: FileItem) => void;
  share: (item: FileItem) => void;
  unshare: (item: FileItem) => void;
  trash: (item: FileItem) => void;
};

export const downloadUrl = (id: number, inline = false) => `/api/files/${id}/download${inline ? "?inline=1" : ""}`;

const menuItem =
  "flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-body-s text-text-2 outline-none data-[highlighted]:bg-elevated data-[highlighted]:text-text";

// 타임라인의 한 항목. 지금 보는 기기에서 보낸 건 오른쪽, 다른 기기에서 온 건 왼쪽.
export function Bubble({
  item,
  mine,
  fresh,
  actions,
}: {
  item: FileItem;
  mine: boolean;
  fresh: boolean;
  actions: BubbleActions;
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
        <Menu.Root>
          <Menu.Trigger aria-label="더 보기" title="더 보기" className={iconButtonClass}>
            <MoreHorizontal className="w-4 h-4" aria-hidden />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align={mine ? "end" : "start"}
              sideOffset={4}
              className="z-40 min-w-44 rounded-md border border-line-2 bg-overlay p-1 shadow-float"
            >
              {!isNote && preview === "tab" && (
                <Menu.Item asChild className={menuItem}>
                  <a href={downloadUrl(item.id, true)} target="_blank" rel="noopener">
                    <ExternalLink className="w-4 h-4" aria-hidden />새 탭에서 열기
                  </a>
                </Menu.Item>
              )}
              {!isNote && (
                <Menu.Item className={menuItem} onSelect={() => actions.rename(item)}>
                  <Pencil className="w-4 h-4" aria-hidden />
                  이름 바꾸기
                </Menu.Item>
              )}
              <Menu.Item className={menuItem} onSelect={() => actions.share(item)}>
                <Link2 className="w-4 h-4" aria-hidden />
                공유 링크 복사
              </Menu.Item>
              {item.shareToken && (
                <Menu.Item className={menuItem} onSelect={() => actions.unshare(item)}>
                  <Link2Off className="w-4 h-4" aria-hidden />
                  공유 끄기
                </Menu.Item>
              )}
              <Menu.Separator className="my-1 h-px bg-line" />
              <Menu.Item className={cn(menuItem, "text-danger data-[highlighted]:text-danger")} onSelect={() => actions.trash(item)}>
                <Trash2 className="w-4 h-4" aria-hidden />
                휴지통으로
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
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
