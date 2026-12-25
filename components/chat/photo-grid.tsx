"use client";

import { memo } from "react";
import { Play } from "lucide-react";
import { PickMark } from "./pick-mark";
import { KindIcon } from "@/components/kind-icon";
import { downloadUrl, setDownloadDrag } from "@/components/items/api";
import { useBroken } from "@/components/items/use-broken";
import { VideoFrame } from "@/components/items/video-frame";
import type { ItemActions } from "@/components/items/use-item-actions";
import { opensInApp } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { sameItemProps } from "@/lib/same-item";
import { dayLabel, groupByDay } from "@/lib/format";

// 사진·영상만 볼 때는 말풍선 대신 날짜별 바둑판으로 (사진 앱처럼). 누르면 크게 보고 좌우로 넘긴다.
export function PhotoGrid({ items, actions, picked }: { items: FileItem[]; actions: ItemActions; /** 여러 개 고르는 중에 골라진 것 */ picked: ReadonlySet<number> }) {
  return groupByDay(items).map((day) => (
    <section key={day.key}>
      {/* 스크롤해도 지금 보는 날짜가 필터 줄 아래에 붙어 있다 */}
      <h2
        className="sticky z-10 mt-1.5 bg-app px-0.5 py-1.5 text-caption font-semibold text-text-2"
        style={{ top: "calc(var(--header-h) + 2.75rem + 1px)" }}
        suppressHydrationWarning
      >
        {dayLabel(day.items[0].createdAt)}
      </h2>
      <ul className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-lg sm:grid-cols-4 md:grid-cols-5">
        {day.items.map((item) => (
          // 화면 밖 칸은 그리지 않는다. 비율을 칸 자체에 줘서 안 그려도 높이가 같다 — 스크롤이 튀지 않게
          <li key={item.id} data-keep={item.id} data-pick={item.id} data-sweep={item.id} data-press draggable onDragStart={(e) => setDownloadDrag(e, item)} className="relative aspect-square [-webkit-touch-callout:none] [content-visibility:auto] pointer-coarse:select-none">
            <Tile item={item} actions={actions} />
            <PickMark on={picked.has(item.id)} label={item.name} className="absolute right-1.5 top-1.5" />
            {picked.has(item.id) && <span aria-hidden className="picked-tile" />}
          </li>
        ))}
      </ul>
    </section>
  ));
}

const Tile = memo(function Tile({ item, actions }: { item: FileItem; actions: ItemActions }) {
  const { failed, onError, ref } = useBroken(item);
  const className = "relative flex h-full w-full items-center justify-center overflow-hidden bg-elevated focus-visible:z-10 focus-visible:shadow-[inset_0_0_0_3px_var(--color-accent)]";
  const inner = (
    <>
      {item.kind === "image" && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/files/${item.id}/thumb?size=md`}
          alt=""
          loading="lazy"
          draggable={false} // 끌면 썸네일이 아니라 원본이 가게 (li 의 onDragStart)
          ref={ref}
          onError={onError}
          className="h-full w-full object-cover"
        />
      ) : item.kind === "video" && opensInApp(item.name) && !failed ? (
        <VideoFrame item={item} className="h-full w-full" onError={onError} />
      ) : (
        <KindIcon kind={item.kind} className="h-12 w-12" />
      )}
      {item.kind === "video" && (
        <span className="absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white">
          <Play className="h-3 w-3 fill-current" aria-hidden />
        </span>
      )}
    </>
  );
  // 브라우저가 바로 못 여는 형식(mkv 등)은 내려받기
  return opensInApp(item.name) ? (
    <button type="button" onClick={() => actions.preview(item)} aria-label={`${item.name} 크게 보기`} className={className}>
      {inner}
    </button>
  ) : (
    <a draggable={false} href={downloadUrl(item.id)} download={item.name} aria-label={`${item.name} 내려받기`} className={className}>
      {inner}
    </a>
  );
}, sameItemProps);
