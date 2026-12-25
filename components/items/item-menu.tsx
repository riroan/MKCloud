"use client";

import { useEffect, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { CircleCheck, Copy, Download, ExternalLink, FolderInput, FolderOpen, Info, Link2, MessageCircle, MoreHorizontal, Pencil, Settings2, Star, StarOff, Trash2 } from "lucide-react";
import { iconButtonClass } from "@/components/ui/button";
import { inlineType, previewKind } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { cn } from "@/lib/utils";
import { downloadUrl } from "./api";
import type { ItemActions } from "./use-item-actions";

const menuContentClass = "menu-content z-40 min-w-44 rounded-lg border border-line-2 bg-overlay p-1.5 shadow-float";
export const menuItemClass =
  "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-body-s text-text-2 outline-none transition-colors data-[highlighted]:bg-elevated data-[highlighted]:text-text";

// 자주 쓰는 넷 — 폰에서는 메뉴 맨 위에 아이콘 한 줄로 (globals.css 의 .item-menu). 열두 줄을 늘어놓으면 휴지통이 화면 밖에 숨는다
const quickClass = cn(menuItemClass, "menu-quick");
const Label = ({ full, short }: { full: string; short: string }) => (
  <>
    <span className="pointer-coarse:sr-only">{full}</span>
    <span className="hidden pointer-coarse:inline" aria-hidden>
      {short}
    </span>
  </>
);

type ItemMenuProps = {
  item: FileItem;
  actions: ItemActions;
  align?: "start" | "end";
  className?: string;
  /** 오른쪽 클릭으로 열 때처럼 밖에서 열고 닫는다 (useContextMenu) */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "폴더에서 보기" — 채팅·검색 결과처럼 담긴 폴더 밖에서 볼 때 */
  showLocation?: boolean;
  /** "채팅에서 보기" — 앞뒤로 무엇을 주고받았는지. 채팅을 거르지 않고 보는 중에는 필요 없다 */
  showInChat?: boolean;
  /** 이미 채팅 화면이면 그쪽에서 옮겨 간다 */
  onShowInChat?: (id: number) => void;
  /** "선택" — 여러 개 고르기 시작 (폰에서는 길게 누르기와 같다) */
  onPick?: () => void;
};

// 항목의 ⋯ 메뉴 — 채팅 말풍선과 폴더 보기의 줄·카드가 같이 쓴다.
// 목록에는 수백 개가 놓이므로 처음 열기 전까지는 그냥 버튼만 둔다 (메뉴를 다 붙여 두면 목록이 몇 배 무거워진다).
export function ItemMenu(props: ItemMenuProps) {
  const [mounted, setMounted] = useState(false);
  if (mounted || props.open) return <FullMenu {...props} />;
  return (
    <button
      type="button"
      aria-label="더 보기"
      title="더 보기"
      aria-haspopup="menu"
      aria-expanded={false}
      className={cn(iconButtonClass, props.className)}
      onClick={() => {
        setMounted(true);
        props.onOpenChange(true);
      }}
    >
      <MoreHorizontal className="w-4 h-4" aria-hidden />
    </button>
  );
}

function FullMenu({
  item,
  actions,
  align = "end",
  className,
  open,
  onOpenChange,
  showLocation,
  showInChat,
  onShowInChat,
  onPick,
}: ItemMenuProps) {
  const isNote = item.text !== null;
  return (
    <Menu.Root open={open} onOpenChange={onOpenChange}>
      <Menu.Trigger aria-label="더 보기" title="더 보기" className={cn(iconButtonClass, className)}>
        <MoreHorizontal className="w-4 h-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <MenuContent align={align} className="item-menu">
          {onPick && (
            <Menu.Item className={menuItemClass} onSelect={onPick}>
              <CircleCheck className="w-4 h-4" aria-hidden />
              선택
            </Menu.Item>
          )}
          {!isNote && (
            <Menu.Item asChild className={quickClass}>
              <a href={downloadUrl(item.id)} download={item.name}>
                <Download className="w-4 h-4" aria-hidden />
                내려받기
              </a>
            </Menu.Item>
          )}
          {/* PDF, 그리고 브라우저가 바로 보여주는 글(txt·md·csv·json) */}
          {!isNote && (previewKind(item.name) === "pdf" || (previewKind(item.name) === "text" && inlineType(item.name))) && (
            <Menu.Item asChild className={menuItemClass}>
              <a href={downloadUrl(item.id, true)} target="_blank" rel="noopener">
                <ExternalLink className="w-4 h-4" aria-hidden />새 탭에서 열기
              </a>
            </Menu.Item>
          )}
          {item.kind === "image" && (
            <Menu.Item className={menuItemClass} onSelect={() => actions.copyImage(item)}>
              <Copy className="w-4 h-4" aria-hidden />
              이미지 복사
            </Menu.Item>
          )}
          <Menu.Item className={quickClass} onSelect={() => actions.star(item)}>
            {item.starred ? <StarOff className="w-4 h-4" aria-hidden /> : <Star className="w-4 h-4" aria-hidden />}
            {item.starred ? <Label full="즐겨찾기 해제" short="별 해제" /> : "즐겨찾기"}
          </Menu.Item>
          {showInChat && (
            <Menu.Item asChild className={menuItemClass}>
              <Link href={`/?at=${item.id}`} prefetch={false} onNavigate={handOver(item.id, onShowInChat)}>
                <MessageCircle className="w-4 h-4" aria-hidden />
                채팅에서 보기
              </Link>
            </Menu.Item>
          )}
          {showLocation && (
            <Menu.Item asChild className={menuItemClass}>
              <Link href={item.folderId === null ? "/files" : `/files?folder=${item.folderId}`}>
                <FolderOpen className="w-4 h-4" aria-hidden />
                폴더에서 보기
              </Link>
            </Menu.Item>
          )}
          <Menu.Item className={quickClass} onSelect={() => actions.move([item])}>
            <FolderInput className="w-4 h-4" aria-hidden />
            <Label full="폴더로 옮기기" short="옮기기" />
          </Menu.Item>
          {isNote ? (
            <Menu.Item className={quickClass} onSelect={() => actions.edit(item)}>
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
          <Menu.Item className={menuItemClass} onSelect={() => actions.info(item)}>
            <Info className="w-4 h-4" aria-hidden />
            정보
          </Menu.Item>
          <Menu.Separator className="my-1 h-px bg-line" />
          <Menu.Item className={cn(quickClass, "text-danger data-[highlighted]:text-danger")} onSelect={() => actions.trash([item])}>
            <Trash2 className="w-4 h-4" aria-hidden />
            <Label full="휴지통으로" short="휴지통" />
          </Menu.Item>
        </MenuContent>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** 새 탭으로 열기 등이 아닌 보통 이동만 넘겨받는다 */
export const handOver = (id: number, go?: (id: number) => void) =>
  go &&
  ((e: { preventDefault: () => void }) => {
    e.preventDefault();
    go(id);
  });

/** 항목을 오른쪽 클릭(길게 누르기 아님)하면 ⋯ 메뉴를 연다 — 파인더·드라이브처럼 */
export function useContextMenu() {
  const [open, setOpen] = useState(false);
  return {
    menu: { open, onOpenChange: setOpen },
    onContextMenu: (e: React.MouseEvent) => {
      // 링크·글 선택 등 브라우저 메뉴가 필요한 곳은 그대로
      if ((e.target as HTMLElement).closest("a[href^='http'], input, textarea") || window.getSelection()?.toString()) return;
      e.preventDefault();
      setOpen(true);
    },
  };
}

// 손가락을 떼고 click 이 올 때까지
const TAP_MS = 700;

/**
 * 폰에서 메뉴 바깥을 눌러 닫을 때, 그 자리에 있던 것까지 눌리지 않게 (사진이 열리거나 폴더로 들어간다).
 * Radix 는 손가락이 닿는 순간 메뉴를 닫고 밑의 것을 다시 누를 수 있게 한다 — 뒤이어 오는 click 하나를 삼킨다.
 */
function swallowTap(e: CustomEvent<{ originalEvent: PointerEvent }>) {
  // 마우스는 그런 일이 없다. 벌써 닫히는 중이면 다음 것을 누르는 것이다
  if (e.detail.originalEvent.pointerType === "mouse" || !document.querySelector('[role="menu"][data-state="open"]')) return;
  const stop = new AbortController();
  const end = () => stop.abort();
  const options = { capture: true, signal: stop.signal };
  window.addEventListener(
    "click",
    (click) => {
      click.preventDefault();
      click.stopPropagation();
      end();
    },
    options,
  );
  setTimeout(() => window.addEventListener("pointerdown", end, options), 0);
  setTimeout(end, TAP_MS);
}

/** 이 앱의 모든 메뉴 상자 */
export function MenuContent({ className, ...props }: React.ComponentProps<typeof Menu.Content>) {
  // 뒤로 가면 닫는다 — 목록이 바뀌어 누른 단추가 화면 밖으로 가면 메뉴는 안 보이는데 아무것도 눌리지 않는다.
  // 여닫는 상태는 메뉴마다 다른 데 있어서 Esc 로 알린다
  useEffect(() => {
    // Esc 로 닫고 스크롤한 다음 ↓ 를 누르면 화면 밖에 남은 그 단추의 메뉴가 열린다 — 단추를 데려온다
    const button = document.querySelector('[aria-haspopup="menu"][aria-expanded="true"]');
    const at = button?.getBoundingClientRect();
    if (at && (at.bottom < 0 || at.top > window.innerHeight)) button!.scrollIntoView({ block: "center" });
    const onBack = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  return (
    <Menu.Content
      sideOffset={4}
      collisionPadding={8}
      className={cn(menuContentClass, className)}
      onCloseAutoFocus={keepDialogFocus}
      onPointerDownOutside={swallowTap}
      {...props}
    />
  );
}

/**
 * 메뉴에서 창(이름 바꾸기 등)을 열었으면, 닫히는 메뉴가 포커스를 자기 버튼으로 되돌리지 않게 한다.
 * 창이 포커스를 도로 가져오면서 입력칸 글을 통째로 선택해, "확장자 앞까지만 선택" 이 풀린다.
 */
function keepDialogFocus(e: Event) {
  if (document.querySelector('[role="dialog"]')) e.preventDefault();
}
