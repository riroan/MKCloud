"use client";

import { useEffect } from "react";
import * as RD from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { returnFocus } from "./return-focus";

// 폰 키보드가 가린 높이를 --kb, 남은 높이를 --vvh 에 적는다. 아이폰은 키보드가 떠도 화면 크기가 그대로라
// 아래에 붙은 시트가 키보드 뒤로 숨는다 — 이 값만큼 올린다 (globals.css .dialog-content).
function useKeyboardInset(active: boolean) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty("--kb", `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
      root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      root.style.removeProperty("--kb");
      root.style.removeProperty("--vvh");
    };
  }, [active]);
}

// 다이얼로그 — 맥에서는 화면 가운데, 폰에서는 아래에서 올라오는 시트. 제목은 필수 (스크린리더), 설명은 선택.
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  useKeyboardInset(open);
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/60" />
        <RD.Content
          // 열릴 때 첫 버튼에 포커스 링이 생겨 "선택된 것"처럼 보이지 않게 상자 자체에 포커스를 둔다.
          // 입력칸이 있는 창은 거기로(data-autofocus) — 메뉴에서 열면 닫히던 메뉴가 포커스를 도로 가져가서
          // autoFocus 만으로는 안 되고, 바로 쓰려면 입력칸을 한 번 더 눌러야 했다
          onOpenAutoFocus={(e) => {
            const content = e.currentTarget as HTMLElement;
            if (content.contains(document.activeElement) && document.activeElement !== content) return;
            e.preventDefault();
            (content.querySelector<HTMLElement>("[data-autofocus]") ?? content).focus();
          }}
          onCloseAutoFocus={(e) => returnFocus(e)}
          tabIndex={-1}
          // 닫히는 애니메이션 동안에도 버튼이 화면에 남아 있다 — 두 번 눌러도 다시 실행되지 않게 막는다
          inert={!open}
          className={cn(
            "dialog-content fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2",
            // 글자를 크게 쓰면 내용이 화면보다 길어질 수 있다 — 화면 안에 두고 안에서 스크롤
            "max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl bg-overlay border border-line-2 p-5 shadow-float focus:outline-none",
            className,
          )}
        >
          <RD.Title className="text-title font-semibold">{title}</RD.Title>
          {description ? (
            <RD.Description className="mt-1.5 text-body-s text-text-2">{description}</RD.Description>
          ) : (
            <RD.Description className="sr-only">{title}</RD.Description>
          )}
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}
