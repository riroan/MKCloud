"use client";

import { useEffect, useRef, useState } from "react";

const TYPING_MS = 250;

/**
 * 검색 칸의 글자. 쓰다가 잠깐 멈추면 onSearch 로 찾는다.
 * 탭을 누르거나 폴더를 여는 등 다른 길로 검색이 풀리거나 걸리면 칸도 따라간다 — 걸려 있지 않은 검색어가 남아 있지 않게.
 * onMoved: 그렇게 바뀌었을 때 (검색 칸을 접거나 펴게)
 */
export function useSearchBox(query: string, place: string, onSearch: (q: string) => void, onMoved?: (query: string) => void) {
  const [text, setText] = useState(query);
  // 마지막으로 찾아 달라고 한 말. 쓰는 중에 앞서 찾은 결과가 늦게 와도 쓰던 글자를 되돌리지 않게, 걸림·풀림이 어긋날 때만 따라간다
  const [asked, setAsked] = useState(query);
  const [moved, setMoved] = useState(0);
  const [at, setAt] = useState({ query, place });
  if (at.query !== query || at.place !== place) {
    setAt({ query, place });
    if (at.place !== place || (query === "") !== (asked === "")) {
      setText(query);
      setMoved((n) => n + 1);
      setAsked(query);
      onMoved?.(query);
    }
  }
  // 기다리는 사이 다른 거르기를 눌렀으면 그 뒤의 것으로 찾는다
  const search = useRef(onSearch);
  useEffect(() => {
    search.current = onSearch;
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // 쓰자마자 다른 곳으로 갔는데 뒤늦게 찾기가 시작돼 도로 끌려오지 않게
  useEffect(() => () => clearTimeout(timer.current), [place, moved]);
  // 뒤로 가면 주소가 먼저 바뀌고 화면은 받은 뒤에 바뀐다. 그 사이에 찾으면 돌아간 자리를 덮어쓴다
  useEffect(() => {
    const onBack = () => clearTimeout(timer.current);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  const change = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setAsked(value.trim());
      search.current(value.trim());
    }, TYPING_MS);
  };
  return [text, change] as const;
}
