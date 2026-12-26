import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// 이어 받은 개수(n)는 같은 화면이다
const here = () => {
  const params = new URLSearchParams(location.search);
  params.delete("n");
  const qs = params.toString();
  return qs ? `${location.pathname}?${qs}` : location.pathname;
};

/**
 * 거르기(검색·종류·즐겨찾기)를 옮겨 다니기. 전체에서 거르기 시작할 때만 기록을 쌓는다 — 뒤로 가면 앱을 벗어나거나
 * 다른 화면으로 가지 않고 전체로 돌아온다. 스스로 풀 때도 그 기록을 되돌려, 보던 자리로 돌아온다.
 */
export function useFilterNav(narrowed: boolean) {
  const router = useRouter();
  const from = useRef<{ href: string; /** 정말 쌓였는지 (도중에 다른 이동으로 바뀌었을 수 있다) */ sure: boolean } | null>(null);
  useEffect(() => {
    if (!narrowed) from.current = null;
    else if (from.current) from.current.sure = true;
  }, [narrowed]);
  return (href: string, narrow: boolean) => {
    if (!narrowed && narrow) {
      from.current = { href: here(), sure: false };
      router.push(href, { scroll: false });
    } else if (narrowed && !narrow && from.current?.sure && from.current.href === href) router.back();
    else router.replace(href, { scroll: false });
  };
}
