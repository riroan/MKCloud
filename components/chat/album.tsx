"use client";

import { memo, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { CircleCheck, Download, FolderInput, Laptop, MoreHorizontal, Smartphone, Trash2 } from "lucide-react";
import { setDownloadDrag } from "@/components/items/api";
import { keepDialogFocus, menuContentClass, menuItemClass } from "@/components/items/item-menu";
import { dropLocalPreview, localPreview } from "@/components/items/local-previews";
import { useBroken } from "@/components/items/use-broken";
import { KindIcon } from "@/components/kind-icon";
import { SaveToPhone } from "@/components/items/save-to-phone";
import type { ItemActions } from "@/components/items/use-item-actions";
import { iconButtonClass } from "@/components/ui/button";
import { wideTiles } from "@/lib/chat-runs";
import type { FileItem } from "@/lib/files";
import { sameItem } from "@/lib/same-item";
import { formatBytes, timeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PickMark } from "./pick-mark";

// 한 번에 보낸 사진 여러 장 → 말풍선 하나에 바둑판으로 (메신저 앨범처럼). 누르면 크게 보고 좌우로 넘긴다.
const MAX_TILES = 9;

type AlbumProps = {
  items: FileItem[];
  mine: boolean;
  fresh: boolean;
  head: boolean;
  actions: ItemActions;
  /** 여러 개 고르는 중에 골라진 id 들 ("3,4") */
  picked: string;
  onPick: (ids: number[]) => void;
};

export const Album = memo(function Album({ items, mine, fresh, head, actions, picked, onPick }: AlbumProps) {
  const ids = items.map((i) => i.id);
  const on = new Set(picked ? picked.split(",").map(Number) : []);
  // 많이 보내면 아홉 칸까지만 — 나머지는 "+21" 을 눌러 크게 보면서 넘긴다
  const tiles = items.slice(0, MAX_TILES);
  const more = items.length - tiles.length;
  const wide = wideTiles(tiles.length);
  const last = items[items.length - 1];
  const zip = `/api/zip?ids=${items.map((i) => i.id).join(",")}`;
  const DeviceIcon = last.device === "mobile" ? Smartphone : Laptop;
  return (
    <div data-keep={items[0].id} data-pick={ids.join()} className={cn("group flex items-end gap-1.5", head ? "mt-4" : "mt-1", mine ? "flex-row-reverse" : "flex-row", fresh && "bubble-in")}>
      <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
        <ul
          className={cn(
            // 큰 글자에서도 옆의 단추 둘(⋯·저장)이 사진을 덮지 않게
            "grid w-64 max-w-[calc(100vw-6.5rem)] grid-cols-6 gap-0.5 overflow-hidden rounded-[1.125rem]",
            mine ? "rounded-br-md" : "rounded-bl-md",
          )}
        >
          {tiles.map((item, i) => {
            // 마지막 칸의 "+21" 은 가려진 사진들까지
            const own = i === tiles.length - 1 ? ids.slice(i) : [item.id];
            const selected = own.every((id) => on.has(id));
            return (
              <li key={item.id} data-pick={own.join()} className={cn("relative", i < wide ? "col-span-3" : "col-span-2")}>
                <Tile item={item} wide={i < wide} more={i === tiles.length - 1 ? more : 0} actions={actions} />
                <PickMark on={selected} label={item.name} className="absolute right-1.5 top-1.5" />
                {selected && <span aria-hidden className="picked-tile" />}
              </li>
            );
          })}
        </ul>
        <p className={cn("mt-1 max-w-full px-1 text-micro tabular-nums text-text-4", mine && "text-right")} suppressHydrationWarning>
          <DeviceIcon className="mr-1.5 inline h-3 w-3 align-[-0.125em]" aria-label={last.device === "mobile" ? "폰에서" : "컴퓨터에서"} />
          {timeLabel(last.createdAt)} · 사진 {items.length}장 · {formatBytes(items.reduce((n, i) => n + i.size, 0))}
        </p>
      </div>
      <div className={cn("bubble-tools relative mb-6 flex shrink-0 items-center", mine && "flex-row-reverse")}>
        {/* 폰에서는 사진 앱에 한꺼번에 저장 (zip 은 폰에서 쓸모가 없어서) */}
        <SaveToPhone items={items} />
        <a
          href={zip}
          download
          aria-label={`사진 ${items.length}장 zip 으로 받기`}
          title="모두 받기 (zip)"
          className={cn(iconButtonClass, "pointer-coarse:hidden")}
        >
          <Download className="w-4 h-4" aria-hidden />
        </a>
        <Menu.Root>
          <Menu.Trigger aria-label={`사진 ${items.length}장 더 보기`} title="더 보기" className={iconButtonClass}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align={mine ? "end" : "start"} sideOffset={4} collisionPadding={8} className={menuContentClass} onCloseAutoFocus={keepDialogFocus}>
              <Menu.Label className="px-2.5 pb-1 pt-1.5 text-micro text-text-4">사진 {items.length}장 모두</Menu.Label>
              <Menu.Item className={menuItemClass} onSelect={() => onPick(ids)}>
                <CircleCheck className="h-4 w-4" aria-hidden />
                선택
              </Menu.Item>
              <Menu.Item className={menuItemClass} onSelect={() => actions.move(items)}>
                <FolderInput className="h-4 w-4" aria-hidden />
                폴더로 옮기기
              </Menu.Item>
              <Menu.Item asChild className={menuItemClass}>
                <a href={zip} download>
                  <Download className="h-4 w-4" aria-hidden />
                  zip 으로 받기
                </a>
              </Menu.Item>
              <Menu.Separator className="mx-1 my-1 h-px bg-line" />
              <Menu.Item className={cn(menuItemClass, "text-danger data-[highlighted]:text-danger")} onSelect={() => actions.trash(items)}>
                <Trash2 className="h-4 w-4" aria-hidden />
                휴지통으로
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        <PickMark on={on.size === ids.length} label={`사진 ${items.length}장 모두`} className={cn("absolute bottom-1", mine ? "right-1" : "left-1")} />
      </div>
    </div>
  );
}, (a, b) =>
  a.mine === b.mine &&
  a.fresh === b.fresh &&
  a.head === b.head &&
  a.actions === b.actions &&
  a.picked === b.picked &&
  a.items.length === b.items.length &&
  a.items.every((item, i) => sameItem(item, b.items[i])),
);

function Tile({ item, wide, more, actions }: { item: FileItem; wide: boolean; more: number; actions: ItemActions }) {
  // 방금 이 기기에서 올린 사진이면 서버 썸네일이 뜰 때까지 원본을 깔아 둔다
  const [local] = useState(() => localPreview(item.id));
  const { failed, onError, ref } = useBroken(item);
  const shape = wide ? "aspect-[4/3]" : "aspect-square";
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => setDownloadDrag(e, item)}
      onClick={() => actions.preview(item)}
      aria-label={more > 0 ? `${item.name} 크게 보기, 그 뒤로 ${more}장 더` : `${item.name} 크게 보기`}
      className="relative block w-full"
    >
      {failed ? (
        <span className={cn("flex w-full items-center justify-center bg-elevated", shape)}>
          <KindIcon kind={item.kind} className="h-10 w-10" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/files/${item.id}/thumb?size=md`}
          alt=""
          loading="lazy"
          ref={ref}
          onError={onError}
          style={local ? { backgroundImage: `url(${local})` } : undefined}
          onLoad={() => local && dropLocalPreview(item.id)}
          className={cn("w-full bg-elevated bg-cover bg-center object-cover", shape)}
        />
      )}
      {more > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-heading font-semibold text-white">+{more}</span>}
    </button>
  );
}
