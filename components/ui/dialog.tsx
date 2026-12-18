"use client";

import * as RD from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

// 화면 가운데 뜨는 다이얼로그. 제목은 필수 (스크린리더), 설명은 선택.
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
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/60" />
        <RD.Content
          // 열릴 때 첫 버튼에 포커스 링이 생겨 "선택된 것"처럼 보이지 않게 상자 자체에 포커스를 둔다.
          // (autoFocus 로 이미 입력칸에 포커스가 있으면 그대로 둔다)
          onOpenAutoFocus={(e) => {
            const content = e.currentTarget as HTMLElement;
            if (content.contains(document.activeElement) && document.activeElement !== content) return;
            e.preventDefault();
            content.focus();
          }}
          tabIndex={-1}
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
