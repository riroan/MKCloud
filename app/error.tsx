"use client";

import { useEffect } from "react";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";

const CHECK_MS = 4_000;
// 서버는 멀쩡한데 이 화면만 계속 안 열릴 수도 있다 — 쉬지 않고 다시 여는 일이 없게
const RELOAD_GAP_MS = 30_000;
const KEY = "mkcloud-error-reload";

function reloadedRecently() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < RELOAD_GAP_MS) return true;
    sessionStorage.setItem(KEY, String(Date.now()));
    return false;
  } catch {
    return true; // 언제 다시 열었는지 적을 수 없으면 저절로 열지 않는다
  }
}

/** 서버가 화면을 그리지 못했을 때 (DB 가 잠깐 안 되는 등). 서버가 괜찮아지면 저절로 다시 연다. */
export default function ErrorScreen() {
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/health", { cache: "no-store" })
        .then((res) => res.ok && !reloadedRecently() && location.reload())
        .catch(() => {});
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <main className="flex flex-1 flex-col">
      <Empty
        icon={CloudOff}
        title="지금은 열 수 없어"
        action={
          <Button variant="tonal" onClick={() => location.reload()}>
            다시 열기
          </Button>
        }
      >
        서버에 문제가 생겼어. 괜찮아지면 저절로 다시 열게. 올린 파일은 그대로 있어.
      </Empty>
    </main>
  );
}
