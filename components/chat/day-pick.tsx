"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * 누르면 달력이 뜨는 날짜 — 고르면 그날 대화로. 글자 위에 투명한 날짜 칸을 겹쳐서 기기가 원래 가진 달력을 쓴다.
 * 부모는 relative 여야 한다.
 */
export function DayPick({ day, onPick, className }: { /** 달력이 처음 보여줄 날 ("2026-03-02") */ day: string; onPick: (day: string) => void; className?: string }) {
  const typing = useRef(false);
  const commit = (el: HTMLInputElement) => {
    const value = el.value;
    el.value = day;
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
        if (!typing.current && !/iP(hone|ad|od)/.test(navigator.userAgent)) commit(e.currentTarget);
      }}
      onBlur={(e) => commit(e.currentTarget)}
    />
  );
}
