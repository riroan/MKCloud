"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import { ExternalLink, FolderInput, Link2, MoreHorizontal, Pencil, Settings2, Star, StarOff, Trash2 } from "lucide-react";
import { iconButtonClass } from "@/components/ui/button";
import { previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { cn } from "@/lib/utils";
import { downloadUrl } from "./api";
import type { ItemActions } from "./use-item-actions";

export const menuContentClass = "menu-content z-40 min-w-44 rounded-lg border border-line-2 bg-overlay p-1.5 shadow-float";
export const menuItemClass =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-body-s text-text-2 outline-none transition-colors data-[highlighted]:bg-elevated data-[highlighted]:text-text";

// 항목의 ⋯ 메뉴 — 채팅 말풍선과 폴더 보기의 줄·카드가 같이 쓴다.
export function ItemMenu({
  item,
  actions,
  align = "end",
  className,
}: {
  item: FileItem;
  actions: ItemActions;
  align?: "start" | "end";
  className?: string;
}) {
  const isNote = item.text !== null;
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="더 보기" title="더 보기" className={cn(iconButtonClass, className)}>
        <MoreHorizontal className="w-4 h-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align={align} sideOffset={4} className={menuContentClass}>
          {!isNote && previewKind(item.name) === "tab" && (
            <Menu.Item asChild className={menuItemClass}>
              <a href={downloadUrl(item.id, true)} target="_blank" rel="noopener">
                <ExternalLink className="w-4 h-4" aria-hidden />새 탭에서 열기
              </a>
            </Menu.Item>
          )}
          <Menu.Item className={menuItemClass} onSelect={() => actions.star(item)}>
            {item.starred ? <StarOff className="w-4 h-4" aria-hidden /> : <Star className="w-4 h-4" aria-hidden />}
            {item.starred ? "즐겨찾기 해제" : "즐겨찾기"}
          </Menu.Item>
          <Menu.Item className={menuItemClass} onSelect={() => actions.move([item])}>
            <FolderInput className="w-4 h-4" aria-hidden />
            폴더로 옮기기
          </Menu.Item>
          {isNote ? (
            <Menu.Item className={menuItemClass} onSelect={() => actions.edit(item)}>
              <Pencil className="w-4 h-4" aria-hidden />
              고치기
            </Menu.Item>
          ) : (
            <Menu.Item className={menuItemClass} onSelect={() => actions.rename(item)}>
              <Pencil className="w-4 h-4" aria-hidden />
              이름 바꾸기
            </Menu.Item>
          )}
          <Menu.Item className={menuItemClass} onSelect={() => actions.share(item)}>
            <Link2 className="w-4 h-4" aria-hidden />
            공유 링크 복사
          </Menu.Item>
          <Menu.Item className={menuItemClass} onSelect={() => actions.shareSettings(item)}>
            <Settings2 className="w-4 h-4" aria-hidden />
            공유 설정
          </Menu.Item>
          <Menu.Separator className="my-1 h-px bg-line" />
          <Menu.Item className={cn(menuItemClass, "text-danger data-[highlighted]:text-danger")} onSelect={() => actions.trash([item])}>
            <Trash2 className="w-4 h-4" aria-hidden />
            휴지통으로
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
