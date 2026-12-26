"use client";

import { useEffect, useRef, useState } from "react";
import { useOnline } from "@/components/items/live";
import { DayPick } from "./day-pick";

// 보고 나서 누를 틈은 있게
const HIDE_AFTER = 1500;

/**
 * 스크롤하는 동안만 필터 줄 아래에 떠서 지금 보는 날짜를 알려준다 (메신저처럼). 멈추면 사라져 내용을 가리지 않는다.
 * 누르면 달력으로 날짜를 골라 옮겨 간다.
 * 날짜 구간은 data-day-label 이 붙은 요소에서 읽는다. 따로 떼어 둔 건 스크롤할 때 타임라인 전체가 다시 그려지지 않게.
 */
export function FloatingDate({ onPick }: { onPick: (day: string) => void }) {
  const [{ label, day }, setDate] = useState({ label: "", day: "" });
  const [visible, setVisible] = useState(false);
  const online = useOnline();
  const pill = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let timer: ReturnType<typeof setTimeout>;
    // 화면을 열며 맨 아래로 옮겨 가는 것까지 스크롤로 치지 않게 — 사람이 움직인 뒤부터
    let touched = false;
    const touch = () => (touched = true);
    // 달력을 연 채로 날짜 칸이 사라지면 달력도 닫힌다 — 닫을 때까지 그대로 둔다
    const picking = () => !!pill.current?.contains(document.activeElement);
    const hideLater = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (picking() ? hideLater() : setVisible(false)), HIDE_AFTER);
    };
    const update = () => {
      frame = 0;
      if (picking()) return;
      const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) + 60 || 120;
      let current: HTMLElement | null = null;
      for (const el of document.querySelectorAll<HTMLElement>("[data-day-label]")) {
        if (el.getBoundingClientRect().top > top) break;
        current = el;
      }
      if (!current) return setVisible(false);
      const { dayLabel: label = "", day = "" } = current.dataset;
      setDate((d) => (d.day === day && d.label === label ? d : { label, day }));
      setVisible(true);
      hideLater();
    };
    const onScroll = () => {
      if (touched && !frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) window.addEventListener(type, touch, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) window.removeEventListener(type, touch);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-10 flex justify-center transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
      // 끊겼다는 안내가 떠 있으면 그 아래로
      style={{ top: `calc(var(--header-h) + ${online ? 3.25 : 6.5}rem)` }}
    >
      <span ref={pill} className={`relative rounded-full border border-line-2 bg-overlay/90 px-3 py-1 text-micro font-medium text-text-2 shadow-float backdrop-blur-md ${visible ? "pointer-events-auto" : ""}`}>
        <span aria-hidden>{label}</span>
        {visible && <DayPick day={day} onPick={onPick} />}
      </span>
    </div>
  );
}
