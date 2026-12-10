"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Action = { label: string; onClick: () => void };
type Toast = { id: number; message: string; tone: "ok" | "error"; action?: Action };

const ToastContext = createContext<(message: string, tone?: Toast["tone"], action?: Action) => void>(() => {});

export const useToast = () => useContext(ToastContext);

// 화면 위쪽에 잠깐 뜨는 알림 (작성 칸을 가리지 않게 위에).
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((message: string, tone: Toast["tone"] = "ok", action?: Action) => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, message, tone, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" || action ? 5000 : 2500);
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
