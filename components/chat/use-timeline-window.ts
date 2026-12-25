"use client";

import { useEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";

const STEP = 60;

/**
 * 타임라인을 최근 것부터 조금씩 그린다. 처음엔 마지막 first 개만, 위로 올라가면 60개씩 더.
 * 가진 걸 다 그렸고 서버에 더 있으면 onNeedMore 를 부른다.
 * focus 를 주면 그 항목 조금 앞부터 그린다.
 * reach: 적어도 이 항목까지는 그린다 — 크게 보기로 멀리 넘겨 보다 닫으면 마지막에 본 것이 있는 데로 가야 한다.
 * 위에 끼워 넣어도 보던 자리가 밀리지 않게 하는 건 KeepPlace 가 맡는다.
 */
export function useTimelineWindow(list: FileItem[], viewKey: string, onNeedMore: (() => void) | null, first = 40, focus = 0, reach = 0) {
  const start = () => {
    const target = focus ? list.findIndex((i) => i.id >= focus) : -1;
    return list[Math.max(0, target < 0 ? list.length - first : Math.min(target - first / 2, list.length - first))]?.id ?? 0;
  };
  // 개수가 아니라 "여기 id 부터" 로 기억한다 — 아래에 새 항목이 와도 위쪽이 잘려 나가지 않게
  const [window_, setWindow] = useState(() => ({ viewKey, from: start() }));
  // 필터·검색이 바뀌면 다시 최근 것부터
  if (window_.viewKey !== viewKey) setWindow({ viewKey, from: start() });
  else if (reach && reach < window_.from) setWindow({ viewKey, from: list[Math.max(0, list.findIndex((i) => i.id >= reach) - STEP)]?.id ?? 0 });
  const { from } = window_;

  const firstShown = list.findIndex((i) => i.id >= from);
  const shown = firstShown <= 0 ? list : list.slice(firstShown);
  const hiddenCount = list.length - shown.length;

  const sentinel = useRef<HTMLDivElement>(null);
  const latest = useRef({ list, hiddenCount, onNeedMore });
  useEffect(() => {
    latest.current = { list, hiddenCount, onNeedMore };
  });

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        const { list, hiddenCount, onNeedMore } = latest.current;
        if (hiddenCount === 0) return onNeedMore?.();
        whenIdle(() => setWindow((w) => ({ ...w, from: list[Math.max(0, hiddenCount - STEP)].id })));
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
    // (onNeedMore: 이동 중이라 건너뛴 뒤 다시 받을 수 있게 됐을 때도)
  }, [from, list.length, viewKey, onNeedMore]);

  return { shown, sentinel };
}
