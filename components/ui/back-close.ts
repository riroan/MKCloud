"use client";

import { useEffect, useRef } from "react";

// 앞의 닫기가 되돌린 기록이 도착할 때까지. 그 전에 새로 쌓으면 엉뚱한 자리에 쌓인다
let popping: Promise<void> = Promise.resolve();
const POP_MS = 500;
// 쌓은 칸이 있는 동안
let covering = false;

// Next 는 상태가 빈 칸으로 돌아오면 가만히 있는다 (그리로 돌아왔는지도 그걸로 안다).
// history.replaceState 는 Next 가 감싸 두어 상태를 채워 넣으니 본래 것을 부른다
const leaveBlank = () => History.prototype.replaceState.call(history, null, "");

/** 덮인 채로 새로 고치면 빈 칸이 남는다. 나중에 그리로 돌아오면 주소만 바뀌므로 다시 연다 (layout 에서 부른다) */
export function useBlankEntries() {
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (e.state === null && !covering && !location.hash) location.reload();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}

type Entry = { href: string; state: Record<string, unknown> | null };
const entry = (): Entry => ({ href: location.href, state: history.state });

/** 되돌리는 중이면 끝난 다음에 — 닫으면서 다른 화면으로 갈 때 */
export const afterBack = (then: () => void) => void popping.then(then);

/** 이어 받은 개수(n, 옛 대화에서는 a·b)만 다르면 같은 목록이다 */
const list = (href: string) => {
  const url = new URL(href);
  for (const name of ["n", "a", "b"]) url.searchParams.delete(name);
  return url.href;
};

/**
 * 화면을 덮는 것(크게 보기)은 뒤로 가기로 닫힌다 — 아이폰에서 옆으로 쓸어 뒤로 가면 보던 사진만 닫히고 목록은 그대로다.
 * 여는 동안 기록을 하나 쌓아 두고, 다른 길로 닫으면 그 하나를 되돌린다.
 *
 * 쌓은 칸은 Next 가 모르게 거둔다. 알리면 덮여 있던 칸의 화면을 다시 그리는데, 여러 장 넘겨 보며 이어 받은 목록이
 * 도로 줄어 마지막에 본 사진이 사라진다. 대신 돌아온 칸에 지금 화면을 적어 넣는다 — 같은 목록의 칸이 둘 남지 않게.
 */
export function useBackClose(open: boolean, onBack: () => void) {
  const close = useRef(onBack);
  // 덮은 동안의 지금 화면 (이어 받으면 주소가 바뀐다)
  const top = useRef<Entry>({ href: "", state: null });
  useEffect(() => {
    close.current = onBack;
    if (history.state) top.current = entry();
  });
  useEffect(() => {
    if (!open) return;
    let state: "waiting" | "pushed" | "gone" = "waiting";
    let restoration: ScrollRestoration = "auto";
    let under = "";
    /** 덮여 있던 칸으로 돌아왔으면 지금 화면을 적어 넣는다. 더 멀리 갔으면 Next 가 옮긴다 */
    const collapse = () => {
      covering = false;
      history.scrollRestoration = restoration;
      if (history.state === null) history.replaceState(top.current.state, "", top.current.href);
    };
    const onPop = () => {
      if (state !== "pushed") return;
      state = "gone";
      collapse();
      close.current();
    };
    void popping.then(() => {
      if (state !== "waiting") return;
      state = "pushed";
      under = location.href;
      // 돌아왔을 때 브라우저가 스크롤을 되돌리지 않게 — 닫으면서 마지막에 본 것이 있는 데로 옮긴다
      restoration = history.scrollRestoration;
      history.scrollRestoration = "manual";
      const before = history.state;
      leaveBlank();
      history.pushState(before, "");
      covering = true;
      top.current = entry();
      window.addEventListener("popstate", onPop);
    });
    return () => {
      window.removeEventListener("popstate", onPop);
      const pushed = state === "pushed";
      state = "gone";
      if (!pushed) return;
      // 닫힌 게 다른 화면으로 가서라면 그 칸에 그대로
      if (list(location.href) !== list(under)) {
        covering = false;
        history.scrollRestoration = restoration;
        return;
      }
      top.current = entry();
      popping = new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          window.removeEventListener("popstate", done);
          collapse();
          resolve();
        };
        const timer = setTimeout(done, POP_MS);
        window.addEventListener("popstate", done);
        history.back();
      });
    };
  }, [open]);
}
