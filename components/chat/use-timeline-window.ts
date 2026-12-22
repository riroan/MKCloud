"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";

const STEP = 60;

/**
 * 타임라인을 최근 것부터 조금씩 그린다. 처음엔 마지막 first 개만, 위로 올라가면 60개씩 더.
 * 가진 걸 다 그렸고 서버에 더 있으면 onNeedMore 를 부른다.
 *
 * 위에 항목을 끼워 넣으면 보던 자리가 밀리는데, 사파리는 이걸 스스로 맞춰 주지 않는다(overflow-anchor 미지원)
 * — 늘어난 높이만큼 직접 스크롤을 옮긴다. 두 번 맞추지 않게 타임라인에는 overflow-anchor: none 을 준다.
 */
export function useTimelineWindow(list: FileItem[], viewKey: string, onNeedMore: (() => void) | null, first = 40) {
  const start = () => list[Math.max(0, list.length - first)]?.id ?? 0;
  // 개수가 아니라 "여기 id 부터" 로 기억한다 — 아래에 새 항목이 와도 위쪽이 잘려 나가지 않게
  const [window_, setWindow] = useState(() => ({ viewKey, from: start() }));
  // 필터·검색이 바뀌면 다시 최근 것부터
  if (window_.viewKey !== viewKey) setWindow({ viewKey, from: start() });
  const { from } = window_;

  const firstShown = list.findIndex((i) => i.id >= from);
  const shown = firstShown <= 0 ? list : list.slice(firstShown);
  const hiddenCount = list.length - shown.length;

  const sentinel = useRef<HTMLDivElement>(null);
  const heightBefore = useRef<number | null>(null);
  const latest = useRef({ list, hiddenCount, onNeedMore });
  useEffect(() => {
    latest.current = { list, hiddenCount, onNeedMore };
  });

  useLayoutEffect(() => {
    if (heightBefore.current === null) return;
    const grown = document.documentElement.scrollHeight - heightBefore.current;
    heightBefore.current = null;
    if (grown > 0) window.scrollBy({ top: grown, behavior: "instant" });
  }, [from]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        const { list, hiddenCount, onNeedMore } = latest.current;
        if (hiddenCount === 0) return onNeedMore?.();
        whenIdle(() => {
          heightBefore.current = document.documentElement.scrollHeight;
          setWindow((w) => ({ ...w, from: list[Math.max(0, hiddenCount - STEP)].id }));
        });
      },
      // 끝에 닿기 전에 미리
      { rootMargin: "2400px 0px 0px 0px" },
    );
    observer.observe(el);

    // 아이폰은 관성으로 미끄러지는 중에 스크롤 위치를 바꾸면 그 자리에서 멈춘다 — 잠깐 멈춘 틈에 끼워 넣고,
    // 끝에 거의 닿았으면 기다리지 않는다
    let lastScroll = 0;
    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => (lastScroll = performance.now());
    window.addEventListener("scroll", onScroll, { passive: true });
    const whenIdle = (grow: () => void) => {
      if (performance.now() - lastScroll > 90 || window.scrollY < 500) return grow();
      timer = setTimeout(() => whenIdle(grow), 40);
    };
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
    // 늘릴 때마다 다시 붙인다 — 늘린 뒤에도 끝이 아직 가까우면 이어서 더 늘리게
  }, [from, list.length, viewKey]);

  return { shown, sentinel };
}
