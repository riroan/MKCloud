import { useEffect } from "react";

// 다른 화면으로 가는 링크를 누른 뒤 새 화면이 뜨기까지. 그 사이에 목록 이어 받기(router.replace)를 하면 Next 가
// 먼저 부른 이동을 취소한다 — 빠르게 스크롤하다 메뉴를 누르면 누른 게 무시된다. 그동안은 이어 받지 않게 한다.

// 가려던 이동이 끝내 안 됐을 때를 대비해, 이만큼 지나면 다시 받는다
const GIVE_UP_MS = 10_000;
let since = -Infinity;

export const markLeaving = () => {
  since = performance.now();
};
export const isLeaving = () => performance.now() - since < GIVE_UP_MS;

/** 목록 화면에서 부른다. viewKey 가 바뀌면 도착한 것 */
export function useLeaving(viewKey: string) {
  useEffect(() => {
    since = -Infinity;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest?.("a");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
      // 파일을 여는 링크는 화면을 옮기지 않는다 (미리보기가 가로챈다)
      if (link.pathname.startsWith("/api/")) return;
      if (link.pathname + link.search !== location.pathname + location.search) markLeaving();
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [viewKey]);
}
