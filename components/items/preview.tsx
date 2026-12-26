"use client";

import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as RD from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Copy, Download, ExternalLink, Link2, MessageCircle, Music, Star, Trash2, X } from "lucide-react";
import { iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { afterBack, useBackClose } from "@/components/ui/back-close";
import { returnFocus } from "@/components/ui/return-focus";
import { useKeep } from "@/components/ui/use-keep";
import { opensInApp, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { formatBytes, formatDate } from "@/lib/format";
import { decodeText } from "@/lib/text-encoding";
import { cn } from "@/lib/utils";
import { downloadUrl, viewSrc } from "./api";
import { copyText } from "./clipboard";
import { focusForKeys } from "./focus-for-keys";
import { ImageStage } from "./image-stage";
import { PdfPreview } from "./pdf-preview";
import { Player } from "./player";
import { SaveToPhone } from "./save-to-phone";
import type { ItemActions } from "./use-item-actions";

const MEDIA_BAR = 80;
const viewable = (i: FileItem) => i.text === null && opensInApp(i.name);
const toolClass = cn(iconButtonClass, "h-11 w-11 text-white/85 hover:bg-white/10 hover:text-white sm:h-9 sm:w-9");

/** 목록에서 이 항목이 있는 자리. 앨범이면 그 칸 (마지막 "+21" 칸은 가려진 것까지) — 감싼 것보다 안쪽이 뒤에 온다 */
const placeOf = (id: number) =>
  document.querySelector<HTMLElement>(`main [data-sweep="${id}"]`) ??
  Array.from(document.querySelectorAll<HTMLElement>("main [data-pick]")).findLast((el) => el.dataset.pick!.split(",").includes(String(id)));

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
  // 보는 사이 목록에서 빠질 수 있다 (즐겨찾기 필터에서 별을 끄거나, 다른 기기에서 지우거나) — 있던 자리의 앞뒤로 계속 넘긴다
  const [spot, setSpot] = useState<{ item: FileItem; prev?: number; next?: number } | null>(null);
  if (index >= 0 && (spot?.item !== gallery[index] || spot.prev !== gallery[index - 1]?.id || spot.next !== gallery[index + 1]?.id))
    setSpot({ item: gallery[index], prev: gallery[index - 1]?.id, next: gallery[index + 1]?.id });
  const left = index < 0 && spot?.item.id === item?.id ? spot : null;
  const beside = (id?: number) => gallery.find((i) => i.id === id) ?? null;
  const prev = left ? beside(left.prev) : (gallery[index - 1] ?? null);
  const next = left ? beside(left.next) : index >= 0 ? (gallery[index + 1] ?? null) : null;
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
  const firstSeen = useRef<number | null>(null);
  const close = () => {
    // 넘겨 보다 닫으면 마지막에 본 것이 보이는 데로 — 사진 앱처럼. 이미 보이면 그대로 둔다
    const place = item && item.id !== firstSeen.current ? placeOf(item.id) : null;
    if (place) {
      const { top, bottom } = place.getBoundingClientRect();
      if (top < 100 || bottom > window.innerHeight - 90) place.scrollIntoView({ block: "center", behavior: "instant" });
    }
    setEnter(null);
    setBars(true);
    onClose();
  };
  useBackClose(!!opened, close);
  const router = useRouter();
  // 옆 사진을 미리 받아 둬서 넘길 때 바로 뜨게
  if (opened) for (const near of [prev, next]) if (near && previewKind(near.name) === "image") preload(viewSrc(near), { as: "image" });
  // 미리보기를 연 뒤 즐겨찾기 등이 바뀌었으면 목록의 새 값으로
  const [star, setStar] = useState<{ id: number; on: boolean } | null>(null);
  const known = item ? (items.find((i) => i.id === item.id) ?? left?.item ?? item) : null;
  // 목록에서 빠진 뒤에는 새 값이 오지 않는다 — 여기서 누른 별을 기억한다
  const current = known && left && star?.id === known.id ? { ...known, starred: star.on } : known;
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
  // 손가락은 영상 위에서도 밀어 넘기고 쓸어내려 닫는다 — 조작 막대가 있는 아래쪽만 양보한다
  const onControls = (target: EventTarget, y: number) => fromMedia(target) && y > (target as HTMLElement).getBoundingClientRect().bottom - MEDIA_BAR;
  const inChat = (id: number) => {
    close();
    // 닫으며 되돌린 기록이 자리 잡은 다음에 옮겨 간다 (닫기는 이 화면이 다시 그려진 뒤에 일어난다)
    setTimeout(() => afterBack(() => (onShowInChat ? onShowInChat(id) : router.push(`/?at=${id}`))), 0);
  };

  return (
    <RD.Root open={!!opened} onOpenChange={(open) => !open && close()}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay preview-backdrop fixed inset-0 z-50 bg-[#05070b]" />
        <RD.Content
          inert={!opened}
          data-bars={bars ? "" : undefined}
          className="preview-content fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] text-white focus:outline-none sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-rows-[auto_minmax(0,1fr)]"
          aria-describedby={undefined}
          // ← → 로 넘길 때 닫기 버튼에 포커스 링이 생기지 않게 화면 자체에 포커스
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            firstSeen.current = item?.id ?? null;
            const content = e.currentTarget as HTMLElement;
            (content.querySelector<HTMLElement>("pre") ?? content).focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => returnFocus(e, item && item.id !== firstSeen.current ? placeOf(item.id)?.querySelector<HTMLElement>(".nav-item, button, a") : null)}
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
            else if (e.repeat) return; // 누르고 있다고 줄줄이 지우지 않게
            else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) trash();
            // Space — 파인더의 훑어보기처럼 다시 누르면 닫힌다. 영상·음악은 멈추고 튼다
            else if (e.key === " " && !(e.target as Element).closest("a, button, input")) {
              e.preventDefault();
              const media = e.currentTarget.querySelector<HTMLMediaElement>("video, audio");
              if (!media) close();
              else if (media.paused) void media.play().catch(() => {});
              else media.pause();
            }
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
                {(kind === "image" || kind === "video") && <SaveToPhone key={item.id} items={[item]} className={toolClass} />}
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
                  <Link href={`/?at=${item.id}`} prefetch={false} aria-label="채팅에서 보기" title="채팅에서 보기" className={toolClass} onNavigate={(e) => {
                      e.preventDefault();
                      inChat(item.id);
                    }}>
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
                          const ok = await copyText(fetch(downloadUrl(current.id)).then(readText));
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
                      onClick={() => {
                        setStar({ id: current.id, on: !current.starred });
                        actions.star(current);
                      }}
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
                  kind === "image" ? "preview-photo absolute inset-0" : "relative col-span-full row-start-2",
                  kind !== "image" && (kind === "pdf" ? "px-2 pb-2 sm:px-4" : "p-4"),
                  enter === "left" && "slide-from-left",
                  enter === "right" && "slide-from-right",
                )}
                onClick={kind === "image" ? undefined : close}
                onTouchStart={(e) => {
                  touch.current = kind === "image" || onControls(e.target, e.touches[0].clientY) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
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
                  <Player key={item.id} item={current} />
                ) : kind === "text" ? (
                  <TextPreview item={item} />
                ) : kind === "pdf" ? (
                  <PdfPreview key={item.id} item={item} />
                ) : kind === "audio" ? (
                  <div
                    className="flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-white/10 bg-white/5 px-5 pb-5 pt-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-white/10">
                      <Music className="h-10 w-10" />
                    </span>
                    <p className="line-clamp-2 text-center text-body font-medium [overflow-wrap:anywhere]">{item.name.replace(/\.[^.]+$/, "")}</p>
                    <Player key={item.id} item={item} />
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
const readText = async (r: Response) => decodeText(new Uint8Array(await r.arrayBuffer()));

function TextPreview({ item }: { item: FileItem }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const cut = item.size > TEXT_LIMIT;
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(downloadUrl(item.id), { signal: ctrl.signal, headers: cut ? { Range: `bytes=0-${TEXT_LIMIT - 1}` } : undefined })
      .then((r) => (r.ok ? readText(r) : Promise.reject(new Error(String(r.status)))))
      .then(setText, () => !ctrl.signal.aborted && setFailed(true));
    return () => ctrl.abort();
  }, [item.id, cut]);

  return (
    <div
      className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-md border border-line bg-surface"
      onClick={(e) => e.stopPropagation()}
    >
      {cut && <p className="border-b border-line px-4 py-2 text-caption text-text-3">앞부분 {formatBytes(TEXT_LIMIT)}만 보여줘 — 전부 보려면 내려받기</p>}
      <pre ref={focusForKeys} tabIndex={0} className="min-h-0 flex-1 outline-none overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-caption leading-relaxed text-text [overflow-wrap:anywhere]">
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
      className={`pressable absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white/90 pointer-coarse:hidden hover:bg-black/70 hover:text-white sm:flex ${
        side === "left" ? "left-3" : "right-3"
      }`}
    >
      <Icon className="w-6 h-6" aria-hidden />
    </button>
  );
}
