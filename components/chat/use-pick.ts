"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sweepFrom, useSweep } from "@/components/items/use-sweep";
import type { FileItem } from "@/lib/files";

const PRESS_MS = 450;

const NONE: ReadonlySet<number> = new Set();
const pickIds = (el: Element | null | undefined) => el?.getAttribute("data-pick")?.split(",").map(Number) ?? [];

/**
 * 채팅에서 여러 개 고르기. ⋯ → 선택 으로 시작하고, 그 뒤로는 말풍선 어디를 눌러도 열리지 않고 골라진다.
 * 말풍선마다 처리기를 달지 않고 타임라인 한곳에서 받는다 — data-pick 에 적힌 항목들이 대상 (앨범은 여러 개).
 * data-press 인 것(사진 바둑판)은 길게 눌러서도 시작한다. 말풍선은 길게 누르면 글자를 고를 수 있어야 해서 뺐다.
 */
export function usePick(list: FileItem[], viewKey: string) {
  const [state, setState] = useState({ viewKey, ids: NONE });
  // 다른 필터·검색으로 옮기면 처음부터
  const ids = state.viewKey === viewKey ? state.ids : NONE;
  const picked = useMemo(() => (ids.size ? list.filter((i) => ids.has(i.id)) : []), [ids, list]);
  const selecting = picked.length > 0;

  const latest = useRef({ list, viewKey, selecting, ids });
  useEffect(() => {
    latest.current = { list, viewKey, selecting, ids };
  });
  const anchor = useRef<number | null>(null);

  const toggle = useCallback((targets: number[], range = false) => {
    if (targets.length === 0) return;
    const { list, viewKey } = latest.current;
    const from = range && anchor.current !== null ? list.findIndex((i) => i.id === anchor.current) : -1;
    const to = list.findIndex((i) => i.id === targets[0]);
    anchor.current = targets[0];
    setState((s) => {
      const next = new Set(s.viewKey === viewKey ? s.ids : NONE);
      if (from >= 0 && to >= 0) for (const i of list.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(i.id);
      else if (targets.every((id) => next.has(id))) targets.forEach((id) => next.delete(id));
      else targets.forEach((id) => next.add(id));
      return { viewKey, ids: next };
    });
  }, []);
  const clear = useCallback(() => setState((s) => ({ ...s, ids: NONE })), []);

  const root = useSweep<HTMLElement>({
    order: () => latest.current.list.map((i) => i.id),
    selected: () => latest.current.ids,
    select: (ids) => setState({ viewKey: latest.current.viewKey, ids }),
  });

  // ─── 길게 누르기 (그대로 쓸면 이어서) ───
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false); // 손을 뗄 때 오는 click 으로 사진이 열리지 않게
  const cancel = () => clearTimeout(timer.current);

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      fired.current = false;
      cancel();
      const target = (e.target as Element).closest("[data-press]");
      if (!target || e.touches.length > 1) return;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(10);
        sweepFrom(target);
        toggle(pickIds(target));
      }, PRESS_MS);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.touches[0].clientX - s.x, e.touches[0].clientY - s.y) > 10) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    // 안드로이드는 길게 누르면 contextmenu 도 온다
    onContextMenuCapture: (e: React.MouseEvent) => {
      if (fired.current) e.preventDefault();
    },
    onClickCapture: (e: React.MouseEvent) => {
      const pressed = fired.current;
      fired.current = false;
      // 메뉴는 포털이라 DOM 밖에서 React 이벤트만 거슬러 올라온다 — 그건 건드리지 않는다
      if (!e.currentTarget.contains(e.target as Node) || (!pressed && !latest.current.selecting)) return;
      const target = (e.target as Element).closest("[data-pick]");
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      if (!pressed) toggle(pickIds(target), e.shiftKey);
    },
  };

  return { ids, picked, selecting, toggle, clear, handlers, root };
}
