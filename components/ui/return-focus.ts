"use client";

// 창 밖에서 마지막으로 포커스가 있던 곳. 여는 때에 재면 늦다 — 입력칸이 있는 창은 autoFocus 로 먼저 가져간다
// (아이폰은 이래야 자판이 올라온다). 메뉴의 항목은 곧 사라지니 그 메뉴의 버튼으로 적는다.
let outside: HTMLElement | null = null;
if (typeof document !== "undefined")
  document.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[role="dialog"]')) return;
    const trigger = el.closest('[role="menu"]')?.getAttribute("aria-labelledby");
    outside = trigger ? document.getElementById(trigger) : el;
  });

/**
 * 창을 닫으면 열기 전에 있던 자리로 포커스를 돌려준다 (Radix 의 onCloseAutoFocus 에). 이 앱의 창은 여는
 * 버튼(Trigger) 없이 상태로 여는 것이라 Radix 가 돌아갈 곳을 몰라, 닫고 나면 화살표·단축키가 처음부터 다시 시작했다.
 * instead: 원래 자리 대신 갈 곳
 */
export function returnFocus(e: Event, instead?: HTMLElement | null) {
  const to = instead ?? outside;
  // 손가락으로는 쓸 일이 없고 테두리만 남는다
  if (!to?.isConnected || !matchMedia("(pointer: fine)").matches) return;
  e.preventDefault();
  to.focus({ preventScroll: true });
}
