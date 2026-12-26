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
  // 다른 필터·검색으로 옮기면 처음부터. 가려 두기만 하면 돌아왔을 때 잊고 있던 선택이 되살아난다
  if (state.viewKey !== viewKey) setState({ viewKey, ids: NONE });
  const ids = state.viewKey === viewKey ? state.ids : NONE;
  const picked = useMemo(() => (ids.size ? list.filter((i) => ids.has(i.id)) : []), [ids, list]);
  const selecting = picked.length > 0;

  const latest = useRef({ list, viewKey, selecting, picked });
  useEffect(() => {
    latest.current = { list, viewKey, selecting, picked };
  });
  const anchor = useRef<number | null>(null);

  const toggle = useCallback((targets: number[], range = false) => {
    if (targets.length === 0) return;
    const { list, viewKey } = latest.current;
    // 고른 게 없으면 예전 기준은 잊는다 — 풀고 나서 Shift 로 하나 골랐는데 그 사이가 다 골라지지 않게
    const from = range && latest.current.selecting && anchor.current !== null ? list.findIndex((i) => i.id === anchor.current) : -1;
    const to = list.findIndex((i) => i.id === targets[0]);
    anchor.current = targets[0];
    setState((s) => {
      // 그새 다른 기기에서 지워 목록에 없는 것은 뺀다 — 되돌렸을 때 몰래 골라져 있지 않게
      const next = new Set(s.viewKey === viewKey && s.ids.size ? list.filter((i) => s.ids.has(i.id)).map((i) => i.id) : NONE);
      if (from >= 0 && to >= 0) {
        for (const i of list.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(i.id);
        targets.forEach((id) => next.add(id)); // 앨범이면 첫 장만이 아니라 전부
      }
      else if (targets.every((id) => next.has(id))) targets.forEach((id) => next.delete(id));
      else targets.forEach((id) => next.add(id));
      return { viewKey, ids: next };
    });
  }, []);
  /** 고른 것을 푼다. done 이 false 로 끝나면(휴지통·옮기기를 하지 못했으면) 다시 고른 채로 — 그사이 새로 고르지 않았으면 */
  const clear = useCallback((done?: Promise<boolean>) => {
    const was = { viewKey: latest.current.viewKey, ids: new Set(latest.current.picked.map((i) => i.id)) };
    setState((s) => ({ ...s, ids: NONE }));
    void done?.then((ok) => ok || setState((s) => (s.viewKey === was.viewKey && s.ids.size === 0 ? was : s)));
  }, []);

  const root = useSweep<HTMLElement>({
    order: () => latest.current.list.map((i) => i.id),
    selected: () => new Set(latest.current.picked.map((i) => i.id)),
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
      (target as HTMLElement).draggable = false; // 아이폰은 draggable 인 것을 길게 누르면 끌기를 시작해 쓸어서 고르기가 끊긴다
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
      if (!e.currentTarget.contains(e.target as Node)) return;
      // 맥의 바둑판은 마우스를 올리면 나오는 동그라미로 시작한다
      const mark = (e.target as Element).closest(".pick-mark");
      if (!pressed && !mark && !latest.current.selecting) return;
      const target = (e.target as Element).closest("[data-pick]");
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      if (!pressed) toggle(pickIds(target), e.shiftKey);
    },
  };

  return { ids, picked, selecting, toggle, clear, handlers, root };
}
