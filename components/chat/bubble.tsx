"use client";

import { memo, useState } from "react";
import { ArrowUpRight, Copy, Download, Folder, Globe, Laptop, Link2, Play, Smartphone, Star } from "lucide-react";
import { Highlight } from "@/components/highlight";
import { KindIcon } from "@/components/kind-icon";
import { PickMark } from "./pick-mark";
import { useBroken } from "@/components/items/use-broken";
import { downloadUrl, pdfLinkProps, setDownloadDrag } from "@/components/items/api";
import { SaveToPhone, SHARE_LIMIT } from "@/components/items/save-to-phone";
import { ItemMenu, useContextMenu } from "@/components/items/item-menu";
import { VideoFrame } from "@/components/items/video-frame";
import { dropLocalPreview, localPreview } from "@/components/items/local-previews";
import type { ItemActions } from "@/components/items/use-item-actions";
import { iconButtonClass } from "@/components/ui/button";
import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { sameItemProps } from "@/lib/same-item";
import { excerpt } from "@/lib/search";
import { formatBytes, soleLink, splitLinks, timeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

// 사진은 제 비율대로 — 세로 스크린샷도 잘리지 않게. 아주 길쭉한 것만 끝을 조금 자른다.
// 크기를 미리 정해 두므로 사진이 늦게 떠도 목록이 밀리지 않는다.
function photoBox(item: FileItem): { width: string; aspectRatio: number } {
  if (!item.width || !item.height) return { width: "14rem", aspectRatio: 1 };
  const ratio = Math.min(2.2, Math.max(0.5, item.width / item.height));
  // 아이콘처럼 작은 그림은 억지로 키우지 않는다 (흐려진다)
  const rem = Math.max(6, Math.min(16, 19 * ratio, item.width / 16));
  return { width: `${rem.toFixed(2)}rem`, aspectRatio: ratio };
}

/** n 번째 줄이 시작하는 자리 (줄이 모자라면 끝) */
const nthLine = (text: string, n: number) => text.split("\n", n).join("\n").length;

// 타임라인의 한 항목. 지금 보는 기기에서 보낸 건 오른쪽, 다른 기기에서 온 건 왼쪽.
export const Bubble = memo(function Bubble({
  item,
  mine,
  fresh,
  actions,
  folderName,
  query,
  head,
  tail,
  onShowInChat,
  selected,
  onPick,
}: {
  item: FileItem;
  mine: boolean;
  fresh: boolean;
  actions: ItemActions;
  /** 담긴 폴더 이름 (없으면 표시 안 함) */
  folderName?: string;
  /** 검색어 — 글·이름에서 맞는 부분을 칠한다 */
  query?: string;
  /** 이어 보낸 묶음의 처음·끝 — 처음 앞에만 간격을 두고, 시각은 끝에만 */
  head: boolean;
  tail: boolean;
  /** 메뉴에 "채팅에서 보기" — 걸러 보는 중일 때 */
  onShowInChat?: (id: number) => void;
  /** 여러 개 고르는 중에 골라졌는지 */
  selected: boolean;
  onPick: (ids: number[]) => void;
}) {
  const isNote = item.text !== null;
  const preview = isNote ? null : previewKind(item.name);
  const { failed: thumbFailed, onError: onThumbError, ref: thumbRef } = useBroken(item);
  // 긴 메모는 접어 두고 "더 보기" 로 펼친다 — 타임라인이 한 메모로 길게 늘어지지 않게
  const long = isNote && (item.text!.length > 600 || item.text!.split("\n").length > 12);
  const [expanded, setExpanded] = useState(false);
  // 접힌 데서 검색어와 맞았으면 그 언저리부터 보여준다
  const shown = isNote ? ((long && !expanded && excerpt(item.text!, query, Math.min(300, nthLine(item.text!, 10)))) || item.text!) : "";
  // 방금 이 기기에서 올린 사진이면 서버 썸네일이 뜰 때까지 원본을 깔아 둔다
  const [local] = useState(() => localPreview(item.id));
  // 크기를 아는 사진이면 그림이 있는 것이다 — 못 받은 건 연결 탓이니 자리를 비워 두고 기다린다 (돌아왔을 때 밀리지 않게)
  const showThumb = item.kind === "image" && (!thumbFailed || item.width !== null);
  // 재생할 수 있는 영상은 앞부분 장면을 사진처럼 보여준다
  const showFrame = preview === "video" && !thumbFailed;
  // 영상 크기는 첫 장면을 저장해야 안다. 보는 도중에 알게 되면 그대로 두고(자리가 밀린다) 다음에 열 때부터 제 비율로
  const [frameSized] = useState(item.width !== null);
  const DeviceIcon = item.device === "mobile" ? Smartphone : Laptop;
  const { menu, onContextMenu } = useContextMenu();
  const hasMeta = tail || item.starred || !!folderName || !!item.shareToken;

  const link = isNote ? soleLink(item.text!) : null;
  const body = link ? (
    // 주소만 보낸 메모 — 어느 사이트인지 한눈에 보이고 어디를 눌러도 열리게
    <a href={link.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 py-2.5 pl-2.5 pr-3.5">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent/12 text-accent">
        <Globe className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-body-s font-medium">
          <Highlight text={link.host} query={query} />
        </span>
        <span className="line-clamp-2 break-all text-micro text-text-3">
          <Highlight text={link.path || "/"} query={query} />
        </span>
      </span>
      <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-text-4" aria-hidden />
    </a>
  ) : isNote ? (
    // 여백은 감싸는 칸에 — 글 칸에 여백이 있으면 접었을 때 다음 줄이 여백에 비쳐 보인다
    <div className="px-3.5 py-2.5">
      <p
        className={cn(
          "whitespace-pre-wrap break-words text-body-s leading-relaxed [overflow-wrap:anywhere]",
          long && !expanded && "line-clamp-[12]",
        )}
      >
        {splitLinks(shown).map((part, i) =>
          part.type === "link" ? (
            <a key={i} href={part.value} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
              {part.value}
            </a>
          ) : (
            <Highlight key={i} text={part.value} query={query} />
          ),
        )}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 block text-caption font-semibold text-accent"
        >
          {expanded ? "접기" : "더 보기"}
        </button>
      )}
    </div>
  ) : showThumb ? (
    <button type="button" onClick={() => actions.preview(item)} aria-label={`${item.name} 크게 보기`} className="block">
      {thumbFailed ? (
        <span style={photoBox(item)} className="flex max-w-full items-center justify-center rounded-[inherit] bg-elevated">
          <KindIcon kind={item.kind} className="h-12 w-12" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/files/${item.id}/thumb`}
          alt={item.name}
          loading="lazy"
          ref={thumbRef}
          onError={onThumbError}
          style={{ ...photoBox(item), ...(local && { backgroundImage: `url(${local})` }) }}
          onLoad={() => local && dropLocalPreview(item.id)}
          className="max-w-full rounded-[inherit] bg-elevated bg-cover bg-center object-cover"
        />
      )}
    </button>
  ) : showFrame ? (
    <button type="button" onClick={() => actions.preview(item)} aria-label={`${item.name} 재생`} className="relative block">
      <VideoFrame item={item} size="sm" style={frameSized ? photoBox(item) : undefined} className={cn("max-w-full rounded-[inherit]", !frameSized && "h-56 w-56 sm:h-64 sm:w-64")} onError={onThumbError} />
      <span className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white">
        <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
      </span>
    </button>
  ) : preview && preview !== "pdf" ? (
    <button type="button" onClick={() => actions.preview(item)} className="block w-full text-left">
      <FileRow item={item} playable={preview === "video" || preview === "audio"} query={query} />
    </button>
  ) : (
    // 그 외 파일은 누르면 바로 내려받기 (PDF 는 새 탭, 폰에서는 크게 보기)
    <a
      {...(preview === "pdf" ? pdfLinkProps(item, actions.preview) : { href: downloadUrl(item.id), download: item.name })}
      className="block"
    >
      <FileRow item={item} query={query} />
    </a>
  );

  return (
    <div
      data-keep={item.id}
      data-pick={item.id}
      onContextMenu={onContextMenu}
      className={cn("group flex flex-col", head ? "mt-4" : "mt-1", mine ? "items-end" : "items-start", fresh && "bubble-in")}
    >
      <div className={cn("flex w-full items-end gap-1.5", mine && "flex-row-reverse")}>
        <div
          // 파일은 끌어서 바탕화면·파인더에 놓으면 원본이 받아진다 (사진도 썸네일이 아니라 원본)
          draggable={!isNote}
          onDragStart={isNote ? undefined : (e) => setDownloadDrag(e, item)}
          className={cn(
            "min-w-0 max-w-[82%] overflow-hidden rounded-[1.125rem] border sm:max-w-md",
            selected && "picked",
            mine ? "border-transparent bg-bubble" : "border-line bg-surface",
            tail && (mine ? "rounded-br-md" : "rounded-bl-md"),
          )}
        >
          {body}
        </div>

        {/* 빠른 동작: 글은 복사, 파일은 내려받기. 한 번만 누르면 되게 항상 보인다. 좌우 어느 쪽이든 말풍선 바로 옆에. */}
        <div className={cn("bubble-tools relative mb-1.5 flex shrink-0 items-center", mine && "flex-row-reverse")}>
          {isNote ? (
            <button type="button" aria-label="복사" title="복사" className={iconButtonClass} onClick={() => actions.copy(item)}>
              <Copy className="w-4 h-4" aria-hidden />
            </button>
          ) : (
            <>
              {/* 폰에서는 사진 앱에 바로 저장 (내려받기는 '파일' 앱으로 간다) */}
              {(item.kind === "image" || item.kind === "video") && <SaveToPhone items={[item]} />}
              <a
                href={downloadUrl(item.id)}
                download={item.name}
                aria-label="내려받기"
                title="내려받기"
                // 폰에서 사진·영상은 위의 저장 버튼이면 된다 (아주 큰 건 그 버튼이 없다) — 내려받기는 ⋯ 안에 있다
                className={cn(iconButtonClass, (item.kind === "image" || item.kind === "video") && item.size <= SHARE_LIMIT && "pointer-coarse:hidden")}
              >
                <Download className="w-4 h-4" aria-hidden />
              </a>
            </>
          )}
          <ItemMenu item={item} actions={actions} align={mine ? "end" : "start"} showLocation showInChat={!!onShowInChat} onShowInChat={onShowInChat} onPick={() => onPick([item.id])} {...menu} />
          <PickMark on={selected} label={isNote ? item.text!.slice(0, 40) : item.name} className={cn("absolute bottom-1", mine ? "right-1" : "left-1")} />
        </div>
      </div>
      {hasMeta && (
        <p className="mt-1 flex max-w-[82%] flex-wrap items-center sm:max-w-md gap-x-1.5 gap-y-0.5 px-1 text-micro tabular-nums text-text-4" suppressHydrationWarning>
          {tail && (
            <>
              <DeviceIcon className="w-3 h-3" aria-label={item.device === "mobile" ? "폰에서" : "컴퓨터에서"} />
              {timeLabel(item.createdAt)}
            </>
          )}
          {tail && (showThumb || showFrame) && <span className="-ml-0.5">· {formatBytes(item.size)}</span>}
          {item.starred && <Star className="w-3 h-3 fill-current text-kind-doc" aria-label="즐겨찾기" />}
          {folderName && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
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
      )}
    </div>
  );
}, sameItemProps);

function FileRow({ item, playable, query }: { item: FileItem; playable?: boolean; query?: string }) {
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
        <span className="line-clamp-2 wrap-anywhere text-body-s font-medium leading-snug text-text">
          <Highlight text={item.name} query={query} />
        </span>
        <span className="mt-0.5 block text-micro tabular-nums text-text-3">{formatBytes(item.size)}</span>
      </span>
    </span>
  );
}
