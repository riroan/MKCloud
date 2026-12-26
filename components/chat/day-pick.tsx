"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

const commitsOnClose = () => /iP(hone|ad|od)/.test(navigator.userAgent);

/**
 * 누르면 달력이 뜨는 날짜 — 고르면 그날 대화로. 글자 위에 투명한 날짜 칸을 겹쳐서 기기가 원래 가진 달력을 쓴다.
 * 부모는 relative 여야 한다.
 */
export function DayPick({ day, onPick, className }: { /** 달력이 처음 보여줄 날 ("2026-03-02") */ day: string; onPick: (day: string) => void; className?: string }) {
  const typing = useRef(false);
  const commit = (el: HTMLInputElement) => {
    const value = el.value;
    el.value = day;
    el.blur(); // 안 보이는 칸에 포커스가 남으면 화살표로 날짜가 몰래 바뀌고 단축키도 안 먹는다
    // 자판으로 "0002" 년처럼 치다 만 것은 버린다
    if (value && value !== day && value >= "2000") onPick(value);
  };
  return (
    <input
      type="date"
      key={day}
      defaultValue={day}
      aria-label="날짜로 이동"
      title="날짜로 이동"
      className={cn("absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0", className)}
      style={{ fontSize: 16 }} // 이보다 작으면 아이폰이 누를 때 화면을 확대한다
      onClick={(e) => {
        typing.current = false;
        try {
          e.currentTarget.showPicker(); // 크롬은 오른쪽 끝 아이콘을 눌러야만 달력이 뜬다
        } catch {}
      }}
      onKeyDown={(e) => {
        typing.current = true;
        if (e.key === "Enter") commit(e.currentTarget);
      }}
      onChange={(e) => {
        // 아이폰은 달력에서 달·해를 돌리는 동안에도 값이 바뀐다 — 달력을 닫을 때(blur) 옮겨 간다
        if (!typing.current && !commitsOnClose()) commit(e.currentTarget);
      }}
      onFocus={(e) => {
        // 달력을 닫고 다시 스크롤하면 놓는다
        const el = e.currentTarget;
        window.addEventListener("wheel", () => el.blur(), { once: true, passive: true });
      }}
      onBlur={(e) => {
        // 다른 데를 누른 것은 고른 게 아니다 — 치다 만 날짜로 튀지 않게
        if (commitsOnClose()) commit(e.currentTarget);
        else e.currentTarget.value = day;
      }}
    />
  );
}
