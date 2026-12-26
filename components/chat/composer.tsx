"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUp, ClipboardPaste, Plus } from "lucide-react";
import { canPaste, readClipboard } from "@/components/items/clipboard";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const DRAFT_KEY = "mkcloud-draft";
const never = () => () => {};

// 화면 아래 고정된 작성 칸: ＋(사진·파일) · 글 · 보내기.
// 맥에서는 Enter 로 보내고 Shift+Enter 로 줄바꿈, 폰에서는 Enter 가 줄바꿈.
// 폰에서 글이 비어 있으면 보내기 자리가 붙여넣기 버튼이 된다 — 복사한 스크린샷을 바로 보내게 (맥은 ⌘V).
export function Composer({
  device,
  onSendText,
  onFiles,
  inputRef,
  onEditLast,
  hidden,
  above,
}: {
  device: string;
  onSendText: (text: string) => void;
  onFiles: (files: File[]) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** 빈 칸에서 ↑ — 방금 보낸 메모 고치기 (슬랙처럼) */
  onEditLast: () => void;
  /** 여러 개 고르는 중 */
  hidden?: boolean;
  /** 작성 칸 바로 위에 떠 있을 것 — 여러 줄을 써서 칸이 커지면 같이 올라간다 */
  above?: React.ReactNode;
}) {
  const [text, setTextState] = useState("");
  // 쓰던 글은 이 기기에 남겨 둔다 — 다른 화면에 다녀오거나 앱이 닫혀도 이어서 쓰게
  const setText = (value: string) => {
    setTextState(value);
    try {
      if (value) localStorage.setItem(DRAFT_KEY, value);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {
      // 저장 공간을 못 쓰는 브라우저 (비공개 모드 등) — 보관만 안 될 뿐
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const canSend = text.trim().length > 0;
  const toast = useToast();
  const pasteReady = useSyncExternalStore(never, canPaste, () => false);
  const pasting = device === "mobile" && pasteReady && text === "";
  const sentAt = useRef(0);

  // 쓴 만큼 커진다 — 어디까지인지는 max-h-* 가 정한다
  const resize = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [inputRef]);
  // 폰을 돌리면 줄 수가 달라진다
  useEffect(() => {
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [resize]);

  useEffect(() => {
    let draft: string | null = null;
    try {
      draft = localStorage.getItem(DRAFT_KEY);
    } catch {}
    if (!draft) return;
    // 서버가 그린 빈 칸과 맞춘 다음에 채운다
    const frame = requestAnimationFrame(() => {
      setTextState(draft);
      requestAnimationFrame(resize);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만
  }, []);

  const send = () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    sentAt.current = performance.now();
    requestAnimationFrame(resize);
    onSendText(value);
  };

  const paste = async () => {
    // 보내기를 두 번 눌렀을 때 두 번째가 붙여넣기가 되지 않게
    if (performance.now() - sentAt.current < 600) return;
    const got = await readClipboard();
    if (!got) return;
    if (got.files.length) return onFiles(got.files);
    if (!got.text.trim()) return toast("붙여넣을 게 없어 — 사진이나 글을 먼저 복사해줘");
    setText(got.text);
    inputRef.current?.focus();
    requestAnimationFrame(resize);
  };

  return (
    <div
      role="region"
      aria-label="보내기"
      // 고르는 중에는 그 자리에 할 일 막대가 뜬다. 높이는 그대로 둔다 — 대화가 밀리지 않게
      className={cn(hidden && "invisible", "bleed-x sticky bottom-0 z-20 border-t border-line backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_88%,transparent)]")}
      style={{
        paddingBottom: "max(env(safe-area-inset-bottom), 0.625rem)",
      }}
    >
      {above}
      <div className="mx-auto flex w-full max-w-3xl items-end gap-2 px-3 pt-2.5">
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
          aria-label="파일 추가"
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
                send();
              } else if (e.key === "ArrowUp" && text === "" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                onEditLast();
              }
            }}
            className="composer-input max-h-[min(10rem,25vh)] min-w-0 flex-1 resize-none bg-transparent px-4 py-2.5 text-body-s leading-snug text-text placeholder:text-text-4 outline-none"
          />
        </div>
        <button
          type="button"
          aria-label={pasting ? "붙여넣기" : "보내기"}
          title={pasting ? "붙여넣기" : "보내기"}
          disabled={!canSend && !pasting}
          // 폰에서 누를 때 글 칸의 포커스를 뺏지 않는다 — 키보드가 내려갔다 올라오지 않고 이어서 쓰게
          onPointerDown={(e) => e.preventDefault()}
          onClick={pasting ? paste : send}
          className={cn(
            "pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
            canSend ? "bg-accent text-accent-ink hover:brightness-110" : pasting ? "bg-elevated text-text-2" : "bg-elevated text-text-4",
          )}
        >
          {pasting ? <ClipboardPaste className="w-5 h-5" aria-hidden /> : <ArrowUp className="w-5 h-5" aria-hidden />}
        </button>
      </div>
    </div>
  );
}
