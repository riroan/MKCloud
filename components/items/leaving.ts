import { useEffect, useState } from "react";

// 다른 화면으로 가는 링크를 누른 뒤 새 화면이 뜨기까지. 그 사이에 목록 이어 받기(router.replace)를 하면 Next 가
// 먼저 부른 이동을 취소한다 — 빠르게 스크롤하다 메뉴를 누르면 누른 게 무시된다. 그동안은 이어 받지 않게 한다.

// 가려던 이동이 끝내 안 됐을 때를 대비해, 이만큼 지나면 다시 받는다
const GIVE_UP_MS = 10_000;
let since = -Infinity;

export const markLeaving = () => {
  since = performance.now();
};
export const isLeaving = () => performance.now() - since < GIVE_UP_MS;

/**
 * 목록 화면에서 부른다. payload: 서버에서 받은 목록 — 새로 오면 어딘가에 도착한 것이다.
 * 가려던 이동이 안 된 채 시간이 지나면 값이 바뀐다 — 그 사이 건너뛴 이어 받기를 다시 하게 loadMore 의 의존성에 넣는다.
 */
export function useLeaving(payload: unknown): number {
  const [gaveUp, setGaveUp] = useState(0);
  useEffect(() => {
    since = -Infinity;
    let timer: ReturnType<typeof setTimeout>;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest?.("a");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
      // 파일을 여는 링크(미리보기가 가로챈다)와 같은 화면 안의 필터는 다른 화면으로 가지 않는다
      if (link.pathname.startsWith("/api/") || link.closest("[data-same-view]")) return;
      if (link.pathname + link.search === location.pathname + location.search) return;
      markLeaving();
      clearTimeout(timer);
      timer = setTimeout(() => setGaveUp((n) => n + 1), GIVE_UP_MS + 50);
    };
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      clearTimeout(timer);
    };
  }, [payload]);
  return gaveUp;
}
