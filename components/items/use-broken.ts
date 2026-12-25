"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";

const FIRST_MS = 2_000;
const MAX_MS = 30_000;
// 받아지는데도 이만큼 거듭 깨지면 그만둔다. 영상은 이 브라우저가 모르는 형식일 때가 많아 적게
const MAX_TRIES = { image: 5, video: 2 };

/**
 * 그림(썸네일)이나 영상 장면을 못 받았는지. 못 받았으면 아이콘으로 대신하다가, 연결 탓이었으면 돌아왔을 때 다시 받는다 —
 * 이동 중에 한 번 끊겼다고 사진이 앱을 다시 열 때까지 아이콘으로 남지 않게.
 * 서버가 그림이 없다고 하면(지원하지 않는 형식 등) 다시 해도 같으니 그만둔다.
 */
export function useBroken(item: Pick<FileItem, "id" | "kind">, url = item.kind === "video" ? downloadUrl(item.id, true) : `/api/files/${item.id}/thumb?size=xs`) {
  const [failed, setFailed] = useState(false);
  const tries = useRef(0);
  const video = url.includes("/download");

  useEffect(() => {
    if (!failed) return;
    const max = video ? MAX_TRIES.video : MAX_TRIES.image;
    let stopped = false;
    let gone = false; // 서버에 없다
    let timer: ReturnType<typeof setTimeout>;
    let wait = Math.min(FIRST_MS * 2 ** tries.current, MAX_MS);
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(check, wait);
      wait = Math.min(wait * 2, MAX_MS);
    };
    const check = async () => {
      clearTimeout(timer);
      if (gone || tries.current >= max) return;
      try {
        // 끝까지 받아 본다 — 머리만 오고 끊기는 일도 있다. 사진은 이때 캐시에 담겨 다시 받지 않는다.
        // 영상은 앞 1바이트만, 캐시가 대신 답하지 않게
        const res = await fetch(url, video ? { headers: { Range: "bytes=0-0" }, cache: "no-store" } : undefined);
        await res.arrayBuffer();
        if (stopped) return;
        if (res.ok) {
          tries.current++;
          return setFailed(false);
        }
        if (res.status < 500) return void (gone = true);
      } catch {
        if (stopped) return;
      }
      later();
    };
    // 다시 연결되면 처음부터 센다
    const online = () => {
      tries.current = 0;
      void check();
    };
    later();
    window.addEventListener("online", online);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [failed, url, video]);

  const onError = useCallback(() => setFailed(true), []);
  // 서버가 그린 <img> 는 React 가 붙기 전에 이미 실패했을 수 있다 (그러면 onError 가 안 온다)
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return { failed, onError, ref };
}
