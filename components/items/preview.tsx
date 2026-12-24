"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { preload } from "react-dom";
import Link from "next/link";
import * as RD from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Copy, Download, ExternalLink, Link2, MessageCircle, Music, Star, Trash2, X } from "lucide-react";
import { iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useKeep } from "@/components/ui/use-keep";
import { opensInApp, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { downloadUrl, viewSrc } from "./api";
import { copyText } from "./clipboard";
import { handOver } from "./item-menu";
import { ImageStage } from "./image-stage";
import { SaveToPhone } from "./save-to-phone";
import { savePoster } from "./video-frame";
import type { ItemActions } from "./use-item-actions";

// PDF 를 열 때만 받는다 (그리는 코드가 크다)
const PdfView = dynamic(() => import("./pdf-view"), { ssr: false, loading: () => <p className="text-body-s text-white/60">불러오는 중…</p> });

const viewable = (i: FileItem) => i.text === null && opensInApp(i.name);
const toolClass = cn(iconButtonClass, "h-11 w-11 text-white/85 hover:bg-white/10 hover:text-white sm:h-9 sm:w-9");

// 사진·영상·음악·글·코드·PDF 를 화면 가득 보기. 지금 화면의 볼 수 있는 항목끼리 ← → 키, 양옆 버튼, 좌우로 밀기로 넘겨 본다.
// 버튼은 폰에서는 엄지가 닿는 아래에, 맥에서는 위 오른쪽에.
export function PreviewDialog({
  item: opened,
  items = [],
  onNavigate,
  actions,
  onClose,
  onNeedMore,
  onNeedNewer,
  showInChat,
  onShowInChat,
}: {
  item: FileItem | null;
  /** 지금 화면에 보이는 항목 (보이는 순서대로) — 이 중 미리 볼 수 있는 것끼리 넘긴다 */
  items?: FileItem[];
  onNavigate?: (item: FileItem) => void;
  /** 보면서 바로 즐겨찾기·휴지통 (사진 앱처럼) */
  actions?: ItemActions;
  onClose: () => void;
  /** 서버에 더 오래된 항목이 남아 있으면 — 앞쪽 끝이 가까워질 때 불러 이어서 넘기게 */
  onNeedMore?: (() => void) | null;
  /** "채팅에서 보기" 버튼 */
  showInChat?: boolean;
  onShowInChat?: (id: number) => void;
  /** 더 새로운 항목이 남아 있으면 — 뒤쪽 끝이 가까워질 때 */
  onNeedNewer?: (() => void) | null;
}) {
  const item = useKeep(opened);
  const kind = item ? previewKind(item.name) : null;
  const gallery = item ? items.filter(viewable) : [];
  const index = item ? gallery.findIndex((i) => i.id === item.id) : -1;
  const prev = index > 0 ? gallery[index - 1] : null;
  const next = index >= 0 && index < gallery.length - 1 ? gallery[index + 1] : null;
  const nearStart = !!opened && index >= 0 && index < 5;
  useEffect(() => {
    if (nearStart) onNeedMore?.();
  }, [nearStart, onNeedMore]);
  const nearEnd = !!opened && index >= 0 && index >= gallery.length - 5;
  useEffect(() => {
    if (nearEnd) onNeedNewer?.();
  }, [nearEnd, onNeedNewer]);
  // 넘긴 방향 — 새 사진이 그쪽에서 들어온다
  const [enter, setEnter] = useState<"left" | "right" | null>(null);
  const [bars, setBars] = useState(true);
  const go = (target: FileItem | null) => {
    if (!target) return;
    setEnter(target === next ? "right" : "left");
    onNavigate?.(target);
  };
  const close = () => {
    setEnter(null);
    setBars(true);
    onClose();
  };
  // 옆 사진을 미리 받아 둬서 넘길 때 바로 뜨게
  if (opened) for (const near of [prev, next]) if (near && previewKind(near.name) === "image") preload(viewSrc(near), { as: "image" });
  // 미리보기를 연 뒤 즐겨찾기 등이 바뀌었으면 목록의 새 값으로
  const current = item ? (items.find((i) => i.id === item.id) ?? item) : null;
  const toast = useToast();
  const trash = () => {
    if (!current || !actions) return;
    // 지우고 다음 것으로 (마지막이면 앞 것, 하나뿐이면 닫기)
    const after = next ?? prev;
    actions.trash([current]);
    if (after) go(after);
    else close();
  };
  const touch = useRef<{ x: number; y: number } | null>(null);
  // 영상·음악 조작 중에는 키·밀기를 그쪽에 양보한다 (탐색·볼륨)
  const fromMedia = (target: EventTarget) => target instanceof HTMLMediaElement;

  return (
    <RD.Root open={!!opened} onOpenChange={(open) => !open && close()}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay fixed inset-0 z-50 bg-[#05070b]/95" />
        <RD.Content
          inert={!opened}
          className="preview-content fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] text-white focus:outline-none sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-rows-[auto_minmax(0,1fr)]"
          aria-describedby={undefined}
          // ← → 로 넘길 때 닫기 버튼에 포커스 링이 생기지 않게 화면 자체에 포커스
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          // 알림의 "되돌리기" 를 눌러도 미리보기가 닫히지 않게. 눌린 알림은 이 이벤트가 오기 전에
          // 이미 사라졌을 수 있다 (화면에서 떨어진 요소) — 그때도 닫지 않는다.
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement;
            if (!target.isConnected || target.closest("[aria-live]")) e.preventDefault();
          }}
          onKeyDown={(e) => {
            if (fromMedia(e.target)) return;
            if (e.key === "ArrowLeft") go(prev);
            else if (e.key === "ArrowRight") go(next);
            // Delete · ⌘⌫ — 휴지통으로 (되돌리기 알림이 뜬다)
            else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) trash();
          }}
        >
          {item && current && (
            <>
              <div className={cn("preview-bar z-10 col-start-1 row-start-1 min-w-0 pb-2 pl-4 sm:pb-3", !bars && "is-hidden")}>
                <RD.Title className="truncate text-body-s font-medium">{item.name}</RD.Title>
                <p className="truncate text-micro tabular-nums text-white/60" suppressHydrationWarning>
                  {/* 아직 다 불러오지 않았으면 몇 번째인지 말할 수 없다 */}
                  {gallery.length > 1 && index >= 0 && !onNeedMore && !onNeedNewer && `${index + 1}/${gallery.length} · `}
                  {formatBytes(item.size)} · {formatDate(item.createdAt)}
                </p>
              </div>
              <div className={cn("preview-bar z-10 col-start-2 row-start-1 flex items-start pr-2 sm:col-start-3 sm:pr-3", !bars && "is-hidden")}>
                <RD.Close aria-label="닫기" title="닫기 (Esc)" className={toolClass}>
                  <X className="h-5 w-5" aria-hidden />
                </RD.Close>
              </div>

              <div
                role="toolbar"
                aria-label="항목 동작"
                className={cn(
                  "preview-bar preview-tools z-10 col-span-2 row-start-3 flex items-center justify-around px-2 pt-1 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:items-start sm:justify-end sm:gap-1 sm:px-0",
                  !bars && "is-hidden",
                )}
              >
                {(kind === "image" || kind === "video") && <SaveToPhone items={[item]} className={toolClass} />}
                <a
                  href={downloadUrl(item.id)}
                  download={item.name}
                  aria-label="내려받기"
                  title="내려받기"
                  // 폰에서는 앞에 사진 앱 저장 버튼이 있으면 그걸로 된다
                  className={cn(toolClass, "sm:order-last pointer-coarse:[[data-save]+&]:hidden")}
                >
                  <Download className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                </a>
                {kind === "pdf" && (
                  <a href={downloadUrl(item.id, true)} target="_blank" rel="noopener" aria-label="새 탭에서 열기" title="새 탭에서 열기" className={toolClass}>
                    <ExternalLink className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                  </a>
                )}
                {showInChat && (
                  <Link href={`/?at=${item.id}`} prefetch={false} aria-label="채팅에서 보기" title="채팅에서 보기" className={toolClass} onClick={close} onNavigate={handOver(item.id, onShowInChat)}>
                    <MessageCircle className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                  </Link>
                )}
                {actions && (
                  <>
                    {kind === "image" && (
                      <button type="button" aria-label="이미지 복사" title="이미지 복사" className={toolClass} onClick={() => actions.copyImage(current)}>
                        <Copy className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                      </button>
                    )}
                    {/* 다 보여주는 크기까지만 — 아주 큰 글을 통째로 클립보드에 넣지 않게 */}
                    {kind === "text" && current.size <= TEXT_LIMIT && (
                      <button
                        type="button"
                        aria-label="내용 복사"
                        title="내용 복사"
                        className={toolClass}
                        onClick={async () => {
                          const ok = await copyText(fetch(downloadUrl(current.id)).then((r) => r.text()));
                          toast(ok ? "내용을 복사했어" : "복사하지 못했어", ok ? "ok" : "error");
                        }}
                      >
                        <Copy className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                      </button>
                    )}
                    <button type="button" aria-label="공유 링크 복사" title="공유 링크 복사" className={toolClass} onClick={() => actions.share(current)}>
                      <Link2 className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={current.starred ? "즐겨찾기 해제" : "즐겨찾기"}
                      aria-pressed={current.starred}
                      title={current.starred ? "즐겨찾기 해제" : "즐겨찾기"}
                      className={cn(toolClass, current.starred && "text-[#f3b755] hover:text-[#f3b755]")}
                      onClick={() => actions.star(current)}
                    >
                      <Star className={cn("h-5 w-5 sm:h-4.5 sm:w-4.5", current.starred && "fill-current")} aria-hidden />
                    </button>
                    <button type="button" aria-label="휴지통으로" title="휴지통으로 (Delete)" className={toolClass} onClick={trash}>
                      <Trash2 className="h-5 w-5 sm:h-4.5 sm:w-4.5" aria-hidden />
                    </button>
                  </>
                )}
              </div>

              {/* 사진은 버튼 줄 뒤까지 화면 전체를 쓰고, 나머지는 두 줄 사이에 */}
              <div
                key={item.id}
                className={cn(
                  "flex min-h-0 items-center justify-center",
                  kind === "image" ? "absolute inset-0 sm:top-14" : "relative col-span-full row-start-2",
                  kind !== "image" && (kind === "pdf" ? "px-2 pb-2 sm:px-4" : "p-4"),
                  enter === "left" && "slide-from-left",
                  enter === "right" && "slide-from-right",
                )}
                onClick={kind === "image" ? undefined : close}
                onTouchStart={(e) => {
                  touch.current = kind === "image" || fromMedia(e.target) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }}
                onTouchEnd={(e) => {
                  const start = touch.current;
                  touch.current = null;
                  if (!start) return;
                  const dx = e.changedTouches[0].clientX - start.x;
                  const dy = e.changedTouches[0].clientY - start.y;
                  // 아래로 쓸어내리면 닫기, 좌우로 밀면 앞뒤로 (사진은 ImageStage 가 직접 다룬다)
                  if (dy > 80 && dy > Math.abs(dx) * 1.5 && kind !== "text" && kind !== "pdf") return close();
                  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
                  go(dx > 0 ? prev : next);
                }}
              >
                {kind === "video" ? (
                  <video
                    src={downloadUrl(item.id, true)}
                    // 영상이 오기 전에도 첫 장면이 보이게
                    poster={current.width !== null ? `/api/files/${item.id}/thumb?size=sm` : undefined}
                    controls
                    autoPlay
                    playsInline
                    // 목록에서 첫 장면을 못 그린 브라우저라도 재생하면 남길 수 있다
                    onTimeUpdate={(e) => e.currentTarget.currentTime >= 0.5 && void savePoster(current, e.currentTarget)}
                    className="max-h-full max-w-full rounded-md"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : kind === "text" ? (
                  <TextPreview item={item} />
                ) : kind === "pdf" ? (
                  <PdfView item={item} />
                ) : kind === "audio" ? (
                  <div
                    className="flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-white/10 bg-white/5 px-5 pb-5 pt-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-white/10">
                      <Music className="h-10 w-10" />
                    </span>
                    <p className="line-clamp-2 text-center text-body font-medium [overflow-wrap:anywhere]">{item.name.replace(/\.[^.]+$/, "")}</p>
                    <audio src={downloadUrl(item.id, true)} controls autoPlay className="w-full" />
                  </div>
                ) : (
                  <ImageStage
                    item={item}
                    hasPrev={!!prev}
                    hasNext={!!next}
                    onStep={(direction) => go(direction === 1 ? next : prev)}
                    onClose={close}
                    onToggleBars={() => setBars((v) => !v)}
                  />
                )}
              </div>
              {prev && <NavButton side="left" onClick={() => go(prev)} />}
              {next && <NavButton side="right" onClick={() => go(next)} />}
            </>
          )}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

// 글·코드 파일 내용. 아주 큰 파일은 앞부분만 받아 보여준다.
const TEXT_LIMIT = 512 * 1024;

function TextPreview({ item }: { item: FileItem }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const cut = item.size > TEXT_LIMIT;
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(downloadUrl(item.id), { signal: ctrl.signal, headers: cut ? { Range: `bytes=0-${TEXT_LIMIT - 1}` } : undefined })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText, () => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [item.id, cut]);

  return (
    <div
      className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-md border border-line bg-surface"
      onClick={(e) => e.stopPropagation()}
    >
      {cut && <p className="border-b border-line px-4 py-2 text-caption text-text-3">앞부분 {formatBytes(TEXT_LIMIT)}만 보여줘 — 전부 보려면 내려받기</p>}
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-caption leading-relaxed text-text [overflow-wrap:anywhere]">
        {failed ? "불러오지 못했어" : text === null ? "불러오는 중…" : text || "(비어 있음)"}
      </pre>
    </div>
  );
}

function NavButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={side === "left" ? "이전" : "다음"}
      title={side === "left" ? "이전 (←)" : "다음 (→)"}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`pressable absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white/90 hover:bg-black/70 hover:text-white sm:flex ${
        side === "left" ? "left-3" : "right-3"
      }`}
    >
      <Icon className="w-6 h-6" aria-hidden />
    </button>
  );
}
