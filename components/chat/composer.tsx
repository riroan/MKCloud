"use client";

import { useRef, useState } from "react";
import { ArrowUp, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

// 화면 아래 고정된 작성 칸: ＋(사진·파일) · 글 · 보내기.
// 맥에서는 Enter 로 보내고 Shift+Enter 로 줄바꿈, 폰에서는 Enter 가 줄바꿈.
export function Composer({
  device,
  onSendText,
  onFiles,
  inputRef,
  onEditLast,
}: {
  device: string;
  onSendText: (text: string) => Promise<boolean>;
  onFiles: (files: File[]) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** 빈 칸에서 ↑ — 방금 보낸 메모 고치기 (슬랙처럼) */
  onEditLast: () => void;
}) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const canSend = text.trim().length > 0;

  const resize = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    requestAnimationFrame(resize);
    const ok = await onSendText(value);
    // 실패하면 쓴 글을 되돌려 놓는다
    if (!ok) {
      setText((current) => current || value);
      requestAnimationFrame(resize);
    }
  };

  return (
    <div
      className="sticky bottom-0 z-20 border-t border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_88%,transparent)]"
      style={{
        paddingBottom: "max(env(safe-area-inset-bottom), 0.625rem)",
        paddingLeft: "max(env(safe-area-inset-left), 0.75rem)",
        paddingRight: "max(env(safe-area-inset-right), 0.75rem)",
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl items-end gap-2 pt-2.5">
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            onFiles(Array.from(e.target.files ?? []));
            e.target.value = ""; // 같은 파일을 다시 골라도 change 가 뜨게
          }}
        />
        <button
          type="button"
          aria-label="사진·파일 보내기"
          title="사진·파일 보내기"
          onClick={() => fileRef.current?.click()}
          className="pressable flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-elevated text-text border border-line hover:border-line-2 sm:px-4"
        >
          <Plus className="w-5 h-5" aria-hidden />
          {/* 넓은 화면에서는 무슨 버튼인지 글로도 보여준다 */}
          <span className="hidden text-body-s font-medium sm:inline">파일 추가</span>
        </button>
        <div className="flex min-h-11 min-w-0 flex-1 items-end rounded-[1.375rem] border border-line bg-surface transition-colors focus-within:border-accent">
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            aria-label="메시지"
            placeholder={device === "mobile" ? "메시지" : "메시지 · 파일은 끌어다 놓거나 붙여넣기"}
            onChange={(e) => {
              setText(e.target.value);
              resize();
            }}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter 는 글자 확정이므로 보내지 않는다
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && device !== "mobile") {
                e.preventDefault();
                void send();
              } else if (e.key === "ArrowUp" && text === "" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                onEditLast();
              }
            }}
            className="composer-input max-h-40 min-w-0 flex-1 resize-none bg-transparent px-4 py-2.5 text-body-s leading-snug text-text placeholder:text-text-4 outline-none"
          />
        </div>
        <button
          type="button"
          aria-label="보내기"
          title="보내기"
          disabled={!canSend}
          onClick={() => void send()}
          className={cn(
            "pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
            canSend ? "bg-accent text-accent-ink hover:brightness-110" : "bg-elevated text-text-4",
          )}
        >
          <ArrowUp className="w-5 h-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
