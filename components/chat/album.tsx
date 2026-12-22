"use client";

import { memo } from "react";
import { Download, Laptop, Smartphone } from "lucide-react";
import { setDownloadDrag } from "@/components/items/api";
import { SaveToPhone } from "@/components/items/save-to-phone";
import type { ItemActions } from "@/components/items/use-item-actions";
import { iconButtonClass } from "@/components/ui/button";
import type { FileItem } from "@/lib/files";
import { sameItem } from "@/lib/same-item";
import { formatBytes, timeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/** 같은 기기에서 2분 안에 이어서 보낸 사진들 */
const SAME_BATCH_MS = 2 * 60_000;
const sameBatch = (a: FileItem, b: FileItem) =>
  a.kind === "image" &&
  b.kind === "image" &&
  a.device === b.device &&
  Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) <= SAME_BATCH_MS;

/** 연달아 보낸 사진은 묶고, 나머지는 하나씩 — 순서는 그대로 */
export function batchPhotos(items: FileItem[]): FileItem[][] {
  const runs: FileItem[][] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && sameBatch(last[last.length - 1], item)) last.push(item);
    else runs.push([item]);
  }
  return runs;
}

/** 같은 기기에서 3분 안에 이어 보낸 것끼리는 붙여 두고 시각은 마지막에만 — 말풍선마다 시각이 붙어 어수선하지 않게 */
const SAME_GROUP_MS = 3 * 60_000;
export type Run = { items: FileItem[]; /** 묶음의 첫 말풍선 */ head: boolean; /** 묶음의 마지막 말풍선 */ tail: boolean };
export function groupRuns(items: FileItem[]): Run[] {
  const runs = batchPhotos(items);
  const joined = (a: FileItem[] | undefined, b: FileItem[] | undefined) =>
    !!a && !!b && a[0].device === b[0].device && +new Date(b[0].createdAt) - +new Date(a[a.length - 1].createdAt) <= SAME_GROUP_MS;
  return runs.map((run, i) => ({ items: run, head: !joined(runs[i - 1], run), tail: !joined(run, runs[i + 1]) }));
}

// 한 번에 보낸 사진 여러 장 → 말풍선 하나에 바둑판으로 (메신저 앨범처럼). 누르면 크게 보고 좌우로 넘긴다.
type AlbumProps = { items: FileItem[]; mine: boolean; fresh: boolean; head: boolean; actions: ItemActions };

export const Album = memo(function Album({ items, mine, fresh, head, actions }: AlbumProps) {
  const cols = items.length === 2 || items.length === 4 ? 2 : 3;
  const last = items[items.length - 1];
  const DeviceIcon = last.device === "mobile" ? Smartphone : Laptop;
  return (
    <div className={cn("group flex items-end gap-1.5", head ? "mt-4" : "mt-1", mine ? "flex-row-reverse" : "flex-row", fresh && "bubble-in")}>
      <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
        <ul
          className={cn(
            "grid w-56 gap-0.5 overflow-hidden rounded-[1.125rem] sm:w-64",
            cols === 2 ? "grid-cols-2" : "grid-cols-3",
            mine ? "rounded-br-md" : "rounded-bl-md",
          )}
        >
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                draggable
                onDragStart={(e) => setDownloadDrag(e, item)}
                onClick={() => actions.preview(item)}
                aria-label={`${item.name} 크게 보기`}
                className="block w-full"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${item.id}/thumb?size=md`} alt={item.name} loading="lazy" className="aspect-square w-full bg-elevated object-cover" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1 flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 px-1 text-micro tabular-nums text-text-4" suppressHydrationWarning>
          <DeviceIcon className="w-3 h-3" aria-label={last.device === "mobile" ? "폰에서" : "컴퓨터에서"} />
          {timeLabel(last.createdAt)} · 사진 {items.length}장 · {formatBytes(items.reduce((n, i) => n + i.size, 0))}
        </p>
      </div>
      <div className="mb-6 flex shrink-0 items-center">
        {/* 폰에서는 사진 앱에 한꺼번에 저장 (zip 은 폰에서 쓸모가 없어서) */}
        <SaveToPhone items={items} />
        <a
          href={`/api/zip?ids=${items.map((i) => i.id).join(",")}`}
          download
          aria-label={`사진 ${items.length}장 zip 으로 받기`}
          title="모두 받기 (zip)"
          className={iconButtonClass}
        >
          <Download className="w-4 h-4" aria-hidden />
        </a>
      </div>
    </div>
  );
}, (a, b) =>
  a.mine === b.mine &&
  a.fresh === b.fresh &&
  a.head === b.head &&
  a.actions === b.actions &&
  a.items.length === b.items.length &&
  a.items.every((item, i) => sameItem(item, b.items[i])),
);
