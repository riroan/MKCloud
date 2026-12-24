"use client";

import { useEffect, useState, type ComponentProps } from "react";
import type { ItemDialogs as Dialogs } from "./dialogs";

// 다이얼로그(미리보기·공유 설정·옮기기…)는 첫 화면에 필요 없다 — 화면이 뜬 다음 따로 받는다.
// next/dynamic 을 쓰면 이걸 받다 한 번 끊겼을 때 채팅 화면 전체가 오류 화면이 되고 앱을 껐다 켤 때까지 돌아오지 않는다.
// 그래서 직접 받고, 끊기면 다시 받는다. 그 사이에 누른 것은 받는 대로 열린다.

const RETRY_MS = 3_000;
const load = () => import("./dialogs").then((m) => m.ItemDialogs);

// 썸네일들 뒤에 줄 서지 않게 코드가 실행되자마자 받기 시작한다 — 화면이 뜨고 바로 눌러도 기다리지 않게
if (typeof window !== "undefined") load().catch(() => {});

export function ItemDialogs(props: ComponentProps<typeof Dialogs>) {
  // 서버가 그린 화면에는 없으니 처음에는 늘 비워 둔다
  const [View, setView] = useState<typeof Dialogs | null>(null);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () =>
      load().then(
        (Loaded) => !stopped && setView(() => Loaded),
        () => {
          if (!stopped) timer = setTimeout(attempt, RETRY_MS);
        },
      );
    void attempt();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return View && <View {...props} />;
}
