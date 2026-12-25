"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Action = { label: string; onClick: () => void };
type Toast = { id: number; message: string; tone: "ok" | "error"; action?: Action };

const UNDO = "되돌리기";
const UNDO_MS = 5 * 60_000;

const ToastContext = createContext<(message: string, tone?: Toast["tone"], action?: Action) => void>(() => {});

export const useToast = () => useContext(ToastContext);

// 화면 위쪽에 잠깐 뜨는 알림 (작성 칸을 가리지 않게 위에).
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((message: string, tone: Toast["tone"] = "ok", action?: Action) => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, message, tone, action }]);
    if (action?.label === UNDO) undo.current = { id, at: Date.now(), run: action.onClick };
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 8000 : tone === "error" ? 5000 : 2500);
  }, []);

  // ⌘Z — 마지막 휴지통·옮기기를 되돌린다. 알림이 사라진 뒤에도 잠깐은 된다
  const undo = useRef<{ id: number; at: number; run: () => void } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const z = e.key.toLowerCase() === "z" || (e.code === "KeyZ" && !/^[a-z]$/i.test(e.key)); // 한글 입력 상태
      const last = undo.current;
      if (!z || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.repeat || !last || Date.now() - last.at > UNDO_MS) return;
      const field = (e.target as Element).closest?.<HTMLInputElement>("input:not([type=checkbox]), textarea");
      if (field && field.value !== "") return; // 쓰던 글을 되돌리는 것
      e.preventDefault();
      undo.current = null;
      last.run();
      setToasts((all) => all.filter((x) => x.id !== last.id));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 4rem)" }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={`toast-in pointer-events-auto flex items-center gap-3 max-w-sm rounded-md border px-4 py-2.5 text-body-s shadow-float ${
              t.tone === "error" ? "bg-overlay border-danger/50 text-danger" : "bg-overlay border-line-2 text-text"
            }`}
          >
            {t.message}
            {t.action && (
              <button
                type="button"
                className="shrink-0 font-semibold text-accent"
                onClick={() => {
                  if (undo.current?.id === t.id) undo.current = null;
                  t.action!.onClick();
                  setToasts((all) => all.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
