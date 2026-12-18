"use client";

import { useEffect } from "react";

// 헤더의 실제 높이를 --header-h 에 적는다. 헤더 아래에 붙는 줄(필터·도구 줄)이 이 값을 쓴다.
// 글자를 크게 쓰는 설정에서는 헤더가 키가 커지므로 고정값으로 둘 수 없다.
export function HeaderSizer() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    if (!header) return;
    const apply = () => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(header);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--header-h");
    };
  }, []);
  return null;
}
