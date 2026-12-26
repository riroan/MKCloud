import { useState } from "react";
import { placeOnBack, type Place } from "./reading-place";

type View = { key: string; at: number; left: { key: string; id: number } | null; focus: number; /** 뒤로 가기로 돌아온, 읽던 자리 */ place: Place | null };

/**
 * 어느 항목으로 스크롤해 둘지. 0 이면 맨 아래(최신).
 * "채팅에서 보기"(at)로 왔으면 그 항목, 거기서 뒤로 돌아오면 떠났던 검색 결과의 그 항목.
 * 그 밖에 뒤로 가기로 돌아왔으면 읽던 자리(place).
 */
export function useJump(filterKey: string, at: number) {
  const [view, setView] = useState<View>(() => {
    const place = placeOnBack(keyOf(filterKey, at));
    return { key: filterKey, at, left: null, focus: place?.id ?? at, place };
  });
  let now = view;
  if (view.key !== filterKey || view.at !== at) {
    if (at) {
      now = { key: filterKey, at, left: view.at ? view.left : { key: view.key, id: at }, focus: at, place: null };
    } else {
      const back = view.at !== 0 && filterKey !== NO_FILTER && view.left?.key === filterKey;
      const place = back ? null : placeOnBack(keyOf(filterKey, 0));
      now = { key: filterKey, at: 0, left: null, focus: back ? view.left!.id : (place?.id ?? 0), place };
    }
    setView(now);
  }
  return { focus: now.focus, place: now.place, viewKey: keyOf(filterKey, at) };
}

const NO_FILTER = "|";
const keyOf = (filterKey: string, at: number) => `${filterKey}|${at}`;

/**
 * 주소가 아직 이 화면을 가리키는지. 뒤로 가면 주소가 먼저 바뀌고 화면은 조금 뒤에 바뀐다 — 그 틈에 옛 화면이
 * 이어 받기를 하면 돌아온 주소를 도로 덮어쓴다.
 */
export function stillAt(viewKey: string) {
  const p = new URLSearchParams(location.search);
  const query = p.get("q")?.trim().slice(0, 100) ?? "";
  return location.pathname === "/" && viewKey === `${p.get("kind") ?? ""}|${query}|${Number(p.get("at") ?? 0)}`;
}

/** 그 항목(또는 그게 든 앨범)을 화면 가운데로. 그새 지워졌으면 바로 앞 것 */
export function scrollToItem(id: number, flash = false) {
  const all = [...document.querySelectorAll<HTMLElement>("main [data-keep]")];
  const el = all.findLast((e) => Number(e.dataset.keep) <= id) ?? all[0];
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "instant" });
  if (!flash) return;
  // 말풍선(앨범이면 사진 묶음) 둘레를 잠깐 빛나게
  const bubble = el.firstElementChild?.firstElementChild ?? el;
  const ring = "0 0 0 3px var(--color-accent)";
  bubble.animate([{ boxShadow: ring }, { boxShadow: ring, offset: 0.6 }, { boxShadow: "0 0 0 3px transparent" }], { duration: 2000, easing: "ease-out" });
}
