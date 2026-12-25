"use client";

import { useEffect, useState } from "react";
import { dayKey } from "@/lib/format";

const today = () => dayKey(new Date().toISOString());

/** 오늘 날짜. 앱을 며칠씩 켜 두므로, 자정이 지나면 화면을 다시 그려 "오늘"·"어제" 를 맞춘다. */
export function useToday(): string {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    // 잠든 동안에는 시계가 돌지 않으니 화면이 돌아왔을 때도 본다
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return day;
}
