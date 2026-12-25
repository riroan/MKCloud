"use client";

import { useEffect, useRef, useState } from "react";

const FIRST = 60;
const STEP = 120;

// 뒤로 가기로 돌아오면 그때 그린 만큼 바로 그린다 — 짧게 그리면 브라우저가 되돌릴 스크롤 자리가 없다
const drawn = new Map<string, number>();
let popped = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (popped = true));
const initial = (viewKey: string) => (popped && drawn.get(viewKey)) || FIRST;

/**
 * 긴 목록을 앞에서부터 조금씩 그린다 — 처음 60개, 끝이 가까워지면 120개씩 더.
 * viewKey 가 바뀌면 (다른 폴더·검색·정렬) 처음부터. 가진 걸 다 그렸고 더 받아올 게 있으면 onNeedMore
 * (바뀌면 다시 살피니 useMemo 로 넘긴다).
 */
export function useGrow(total: number, viewKey: string, onNeedMore: (() => void) | null) {
  const [state, setState] = useState(() => ({ viewKey, count: initial(viewKey) }));
  if (state.viewKey !== viewKey) setState({ viewKey, count: initial(viewKey) });
  const count = Math.min(state.count, total);

  useEffect(() => {
    popped = false;
  }, [viewKey]);
  useEffect(() => {
    drawn.set(viewKey, count);
  }, [viewKey, count]);

  const sentinel = useRef<HTMLDivElement>(null);
  const latest = useRef({ done: count >= total, onNeedMore });
  useEffect(() => {
    latest.current = { done: count >= total, onNeedMore };
  });
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        if (latest.current.done) latest.current.onNeedMore?.();
        else setState((s) => ({ ...s, count: s.count + STEP }));
      },
      { rootMargin: "0px 0px 1200px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, total, viewKey, onNeedMore]);

  return { count, sentinel };
}
