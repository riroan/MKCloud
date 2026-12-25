"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";

const FIRST_MS = 2_000;
const MAX_MS = 30_000;

/**
 * 그림(썸네일)이나 영상 장면을 못 받았는지. 못 받았으면 아이콘으로 대신하다가, 연결 탓이었으면 돌아왔을 때 다시 받는다 —
 * 이동 중에 한 번 끊겼다고 사진이 앱을 다시 열 때까지 아이콘으로 남지 않게.
 * 서버가 그림이 없다고 하면(지원하지 않는 형식 등) 다시 해도 같으니 그만둔다.
 */
export function useBroken(item: Pick<FileItem, "id" | "kind">, url = item.kind === "video" ? downloadUrl(item.id, true) : `/api/files/${item.id}/thumb?size=xs`) {
  const [failed, setFailed] = useState(false);
  const again = useRef(false);
  const video = url.includes("/download");

  useEffect(() => {
    if (!failed || again.current) return;
    let stopped = false;
    let wait = FIRST_MS;
    let timer: ReturnType<typeof setTimeout>;
    let offline = false;
    const check = async () => {
      clearTimeout(timer);
      try {
        const res = await fetch(url, video ? { headers: { Range: "bytes=0-0" } } : undefined);
        if (stopped) return;
        if (res.ok) {
          // 영상을 받을 수는 있는데 못 여는 것이면 이 브라우저가 모르는 형식이다
          if (video && !offline) return;
          again.current = true; // 받아지는데도 또 깨지면 그만둔다
          return setFailed(false);
        }
        if (res.status < 500) return;
      } catch {
        offline = true;
      }
      if (stopped) return;
      timer = setTimeout(check, wait);
      wait = Math.min(wait * 2, MAX_MS);
    };
    timer = setTimeout(check, video ? 0 : FIRST_MS);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", check);
    };
  }, [failed, url, video]);

  const onError = useCallback(() => setFailed(true), []);
  // 서버가 그린 <img> 는 React 가 붙기 전에 이미 실패했을 수 있다 (그러면 onError 가 안 온다)
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return { failed, onError, ref };
}
