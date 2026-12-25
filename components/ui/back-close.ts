"use client";

import { useEffect, useRef } from "react";
import { markLeaving } from "@/components/items/leaving";

// 앞의 닫기가 되돌린 기록이 도착할 때까지. 그 전에 새로 쌓으면 엉뚱한 자리에 쌓인다
let popping: Promise<void> = Promise.resolve();
const POP_MS = 500;
// 덮인 화면의 칸에 다는 표
const UNDER = "mkUnder";

/** 되돌리는 중이면 끝난 다음에 — 닫으면서 다른 화면으로 갈 때 */
export const afterBack = (then: () => void) => void popping.then(then);

/**
 * 화면을 덮는 것(크게 보기)은 뒤로 가기로 닫힌다 — 아이폰에서 옆으로 쓸어 뒤로 가면 보던 사진만 닫히고 목록은 그대로다.
 * 여는 동안 기록을 하나 쌓아 두고, 다른 길로 닫으면 그 하나를 되돌린다.
 *
 * 여러 장 넘겨 보면 목록을 이어 받으면서 주소(n)가 바뀐다. 그때는 예전 칸으로 돌아가면 받은 것이 도로 줄어
 * 마지막에 본 사진이 사라지므로, 쌓은 칸에 그대로 남는다.
 */
export function useBackClose(open: boolean, onBack: () => void) {
  const close = useRef(onBack);
  // 쌓은 칸의 지금 주소
  const now = useRef("");
  useEffect(() => {
    close.current = onBack;
    if (!history.state?.[UNDER]) now.current = location.href;
  });
  useEffect(() => {
    if (!open) return;
    let state: "waiting" | "pushed" | "gone" = "waiting";
    let restoration: ScrollRestoration = "auto";
    let under = "";
    const unmark = () => {
      history.scrollRestoration = restoration;
      if (history.state?.[UNDER]) history.replaceState({ ...history.state, [UNDER]: undefined }, "");
    };
    const onPop = () => {
      if (state !== "pushed") return;
      state = "gone";
      unmark();
      if (now.current === under) return close.current();
      markLeaving(); // 잠깐 줄어든 목록이 이어 받기를 시작하지 않게
      window.addEventListener("popstate", () => setTimeout(() => close.current(), 0), { once: true });
      history.forward();
    };
    void popping.then(() => {
      if (state !== "waiting") return;
      state = "pushed";
      now.current = under = location.href;
      // 돌아왔을 때 브라우저가 스크롤을 되돌리지 않게 — 닫으면서 마지막에 본 것이 있는 데로 옮긴다
      restoration = history.scrollRestoration;
      history.scrollRestoration = "manual";
      const before = history.state;
      history.replaceState({ ...before, [UNDER]: true }, "");
      history.pushState(before, "");
      window.addEventListener("popstate", onPop);
    });
    return () => {
      window.removeEventListener("popstate", onPop);
      const pushed = state === "pushed";
      state = "gone";
      if (!pushed) return;
      if (location.href !== under) return unmark();
      popping = new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          window.removeEventListener("popstate", done);
          unmark();
          resolve();
        };
        const timer = setTimeout(done, POP_MS);
        window.addEventListener("popstate", done);
        history.back();
      });
    };
  }, [open]);
}
