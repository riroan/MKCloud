"use client";

import { useEffect, useRef } from "react";

// 앞의 닫기가 되돌린 기록이 도착할 때까지. 그 전에 새로 쌓으면 엉뚱한 자리에 쌓인다
let popping: Promise<void> = Promise.resolve();
const POP_MS = 500;

/** 되돌리는 중이면 끝난 다음에 — 닫으면서 다른 화면으로 갈 때 */
export const afterBack = (then: () => void) => void popping.then(then);

/**
 * 화면을 덮는 것(크게 보기)은 뒤로 가기로 닫힌다 — 아이폰에서 옆으로 쓸어 뒤로 가면 보던 사진만 닫히고 목록은 그대로다.
 * 여는 동안 기록을 하나 쌓아 두고, 다른 길로 닫으면 그 하나를 되돌린다.
 */
export function useBackClose(open: boolean, onBack: () => void) {
  const close = useRef(onBack);
  useEffect(() => {
    close.current = onBack;
  });
  useEffect(() => {
    if (!open) return;
    let state: "waiting" | "pushed" | "gone" = "waiting";
    let restoration: ScrollRestoration = "auto";
    const onPop = () => {
      if (state !== "pushed") return;
      state = "gone";
      history.scrollRestoration = restoration;
      close.current();
    };
    void popping.then(() => {
      if (state !== "waiting") return;
      state = "pushed";
      // 돌아왔을 때 브라우저가 스크롤을 되돌리지 않게 — 닫으면서 마지막에 본 것이 있는 데로 옮긴다
      restoration = history.scrollRestoration;
      history.scrollRestoration = "manual";
      history.pushState(history.state, "");
      window.addEventListener("popstate", onPop);
    });
    return () => {
      window.removeEventListener("popstate", onPop);
      const pushed = state === "pushed";
      state = "gone";
      if (!pushed) return;
      popping = new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          window.removeEventListener("popstate", done);
          history.scrollRestoration = restoration;
          resolve();
        };
        const timer = setTimeout(done, POP_MS);
        window.addEventListener("popstate", done);
        history.back();
      });
    };
  }, [open]);
}
