"use client";

import { startTransition, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";

const CHECK_MS = 4_000;
// 서버는 멀쩡한데 이 화면만 계속 안 열릴 수도 있다 — 쉬지 않고 다시 여는 일이 없게
const RETRY_GAP_MS = 30_000;
let lastRetry = -Infinity;

/** 서버가 화면을 그리지 못했을 때 (DB 가 잠깐 안 되는 등). 서버가 괜찮아지면 저절로 다시 연다. */
export default function ErrorScreen({ reset }: { reset: () => void }) {
  const router = useRouter();
  // 페이지를 새로 여는 게 아니라 화면 데이터만 다시 받는다 — 뒤에서 올라가던 파일이 끊기지 않게
  const retry = useCallback(() => {
    lastRetry = performance.now();
    startTransition(() => {
      router.refresh();
      reset();
    });
  }, [router, reset]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/health", { cache: "no-store" })
        .then((res) => res.ok && performance.now() - lastRetry > RETRY_GAP_MS && retry())
        .catch(() => {});
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [retry]);

  return (
    <main className="flex flex-1 flex-col">
      <Empty
        icon={CloudOff}
        title="지금은 열 수 없어"
        action={
          // 방금 다시 받았는데도 또 이 화면이면 켜져 있는 앱이 잘못된 것이다 — 통째로 새로 연다
          <Button variant="tonal" onClick={() => (performance.now() - lastRetry < RETRY_GAP_MS ? location.reload() : retry())}>
            다시 열기
          </Button>
        }
      >
        서버에 문제가 생겼어. 괜찮아지면 저절로 다시 열게. 올린 파일은 그대로 있어.
      </Empty>
    </main>
  );
}
