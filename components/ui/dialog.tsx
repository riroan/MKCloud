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
          className={cn(
            "dialog-content fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2",
            "rounded-xl bg-overlay border border-line-2 p-5 shadow-float focus:outline-none",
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
