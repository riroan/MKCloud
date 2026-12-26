import { hasStarted } from "@/components/back-link";

// 대화에서 읽던 자리. 설정이나 파일에 갔다가 뒤로 돌아오면 맨 아래가 아니라 읽던 데서 이어 본다.
// 브라우저 기록의 그 칸에 적어 둔다 — 링크를 눌러 새로 온 것이면 적힌 게 없으니 최신을 보여준다.

export type Place = { view: string; id: number; /** 화면 위에서 얼마나 떨어져 있었는지 */ top: number };

const KEY = "mkPlace";

function current(view: string): Place | null {
  const edge = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
  const all = document.querySelectorAll<HTMLElement>("main [data-keep]");
  let [lo, hi] = [0, all.length - 1];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (all[mid].getBoundingClientRect().bottom > edge) hi = mid;
    else lo = mid + 1;
  }
  return all[lo] ? { view, id: Number(all[lo].dataset.keep), top: all[lo].getBoundingClientRect().top } : null;
}

/** 지금 화면의 맨 위에 걸친 항목을 적어 둔다. atBottom 이면 최신을 보던 것이라 지운다 */
export function savePlace(view: string, atBottom: boolean) {
  const place = atBottom ? null : current(view);
  if (!place && !history.state?.[KEY]) return;
  try {
    history.replaceState({ ...history.state, [KEY]: place }, "");
  } catch {
    // 사파리는 짧은 사이에 너무 많이 적으면 거절한다 — 다음에 멈췄을 때 적는다
  }
}

/** 뒤로 가기로 돌아왔으면 그때 읽던 자리. 새로 고친 것이면 최신을 보여준다 */
export function placeOnBack(view: string): Place | null {
  if (typeof window === "undefined" || !hasStarted()) return null;
  const place = history.state?.[KEY] as Place | null | undefined;
  return place?.view === view ? place : null;
}

export function scrollToPlace({ id, top }: Place) {
  const all = [...document.querySelectorAll<HTMLElement>("main [data-keep]")];
  const el = all.findLast((e) => Number(e.dataset.keep) <= id) ?? all[0];
  if (el) window.scrollBy({ top: el.getBoundingClientRect().top - top, behavior: "instant" });
}
