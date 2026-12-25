"use client";

import { useRef, useState } from "react";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";
import { MediaFailed } from "./media-failed";
import { savePoster } from "./video-frame";

/** 크게 보기의 영상·음악. 도중에 끊기면 알리고, 다시 시도하면 듣던(보던) 자리부터 */
export function Player({ item }: { item: FileItem }) {
  const [failed, setFailed] = useState(false);
  const at = useRef(0);
  if (failed) return <MediaFailed id={item.id} message="재생하지 못했어 — 연결이 끊겼거나, 이 브라우저가 모르는 형식이야" onRetry={() => setFailed(false)} />;
  const props = {
    src: downloadUrl(item.id, true),
    controls: true,
    autoPlay: true,
    onError: () => setFailed(true),
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      if (at.current > 0) e.currentTarget.currentTime = at.current;
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget;
      if (!el.error) at.current = el.currentTime;
      // 목록에서 첫 장면을 못 그린 브라우저라도 재생하면 남길 수 있다
      if (el instanceof HTMLVideoElement && el.currentTime >= 0.5) void savePoster(item, el);
    },
  };
  if (item.kind !== "video") return <audio {...props} className="w-full" />;
  return (
    <video
      {...props}
      // 영상이 오기 전에도 첫 장면이 보이게
      poster={item.width !== null ? `/api/files/${item.id}/thumb?size=sm` : undefined}
      playsInline
      className="max-h-full max-w-full rounded-md"
      onClick={(e) => e.stopPropagation()}
    />
  );
}
