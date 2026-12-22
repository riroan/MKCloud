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

// 한 번에 보낸 사진 여러 장 → 말풍선 하나에 바둑판으로 (메신저 앨범처럼). 누르면 크게 보고 좌우로 넘긴다.
const MAX_TILES = 9;

type AlbumProps = { items: FileItem[]; mine: boolean; fresh: boolean; head: boolean; actions: ItemActions };

export const Album = memo(function Album({ items, mine, fresh, head, actions }: AlbumProps) {
  // 많이 보내면 아홉 칸까지만 — 나머지는 "+21" 을 눌러 크게 보면서 넘긴다
  const tiles = items.slice(0, MAX_TILES);
  const more = items.length - tiles.length;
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
          {tiles.map((item, i) => (
            <li key={item.id} className="relative">
              <button
                type="button"
                draggable
                onDragStart={(e) => setDownloadDrag(e, item)}
                onClick={() => actions.preview(item)}
                aria-label={i === tiles.length - 1 && more > 0 ? `${item.name} 크게 보기, 그 뒤로 ${more}장 더` : `${item.name} 크게 보기`}
                className="block w-full"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${item.id}/thumb?size=md`} alt={item.name} loading="lazy" className="aspect-square w-full bg-elevated object-cover" />
                {i === tiles.length - 1 && more > 0 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-heading font-semibold text-white">+{more}</span>
                )}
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
