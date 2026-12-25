"use client";

import { useEffect, useRef } from "react";

const EDGE = 110; // 화면 위아래 끝에서 이 안으로 들어오면 저절로 넘긴다
const MAX_SPEED = 14;

type Sweep = {
  /** 화면에 놓인 순서대로 모든 id */
  order: () => number[];
  selected: () => ReadonlySet<number>;
  select: (ids: Set<number>) => void;
};

/** 길게 눌러 고르는 순간 알린다 — 고르기 전에 불러야 한다 (그때까지 고른 것을 기억해 두므로) */
export const sweepFrom = (el: Element) => el.dispatchEvent(new CustomEvent("sweepstart", { bubbles: true }));

/**
 * 길게 누른 손가락을 떼지 않고 쓸면 지나간 데까지 이어서 고른다 (아이폰 사진 앱처럼). 되돌아오면 도로 풀린다.
 * 대상은 data-sweep={id} 가 붙은 것들. 돌려준 ref 를 그것들을 담은 요소에 단다.
 */
export function useSweep<T extends HTMLElement>(sweep: Sweep) {
  const root = useRef<T>(null);
  const latest = useRef(sweep);
  useEffect(() => {
    latest.current = sweep;
  });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let now: { from: number; last: number; on: boolean; base: Set<number>; order: number[]; x: number; y: number; frame: number; startY: number } | null = null;

    const idAt = (target: Element | null) => Number(target?.closest<HTMLElement>("[data-sweep]")?.dataset.sweep ?? NaN);
    // 손가락이 헤더나 아래 막대 위에 있으면 화면 가운데 쪽으로 가장 가까운 것
    const under = (x: number, y: number) => {
      const step = y < window.innerHeight / 2 ? 24 : -24;
      for (let k = 0; k < 8; k++) {
        const id = idAt(document.elementFromPoint(x, y + k * step));
        if (id) return id;
      }
      return NaN;
    };
    const reach = () => {
      if (!now) return;
      const i = now.order.indexOf(under(now.x, now.y));
      if (i < 0 || i === now.last) return;
      now.last = i;
      const next = new Set(now.base);
      for (const id of now.order.slice(Math.min(now.from, i), Math.max(now.from, i) + 1)) {
        if (now.on) next.add(id);
        else next.delete(id);
      }
      latest.current.select(next);
    };
    const nudge = () => {
      if (!now) return;
      const { y, startY } = now;
      // 끝에 있는 것을 눌러 시작했으면 그쪽으로 더 움직였을 때만
      const top = EDGE + 60; // 위에는 헤더가 있다
      const bottom = window.innerHeight - EDGE;
      const over = y < top && y < startY - 16 ? y - top : y > bottom && y > startY + 16 ? y - bottom : 0;
      now.frame = over ? requestAnimationFrame(nudge) : 0;
      if (!over) return;
      window.scrollBy({ top: Math.max(-1, Math.min(1, over / EDGE)) * MAX_SPEED, behavior: "instant" });
      reach();
    };

    let touchedY = 0;
    const onTouch = (e: TouchEvent) => {
      touchedY = e.touches[0].clientY;
      // 누르고 있는 것이 도중에 지워지면 손을 떼도 여기까지 알려오지 않는다 — 그것에서 직접 듣는다
      for (const type of ["touchend", "touchcancel"]) e.target?.addEventListener(type, onEnd, { once: true });
    };
    const onStart = (e: Event) => {
      const id = idAt(e.target as Element);
      const { order, selected } = latest.current;
      const list = order();
      const from = list.indexOf(id);
      if (from < 0) return;
      const base = new Set(selected());
      now = { from, last: from, on: !base.has(id), base, order: list, x: 0, y: 0, frame: 0, startY: touchedY };
    };
    const onMove = (e: TouchEvent) => {
      if (!now) return;
      e.preventDefault(); // 고르는 동안은 화면이 따라 움직이지 않게
      now.x = e.touches[0].clientX;
      now.y = e.touches[0].clientY;
      reach();
      if (!now.frame) nudge();
    };
    const onEnd = () => {
      if (now) cancelAnimationFrame(now.frame);
      now = null;
    };

    el.addEventListener("touchstart", onTouch, { passive: true });
    el.addEventListener("sweepstart", onStart);
    // React 의 onTouchMove 는 스크롤을 막을 수 없다 (passive)
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      onEnd();
      el.removeEventListener("touchstart", onTouch);
      el.removeEventListener("sweepstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  return root;
}
