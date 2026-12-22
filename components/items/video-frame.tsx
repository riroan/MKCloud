"use client";

import { useState } from "react";
import { downloadUrl } from "./api";

// 영상 앞부분 한 장면을 썸네일처럼 + 왼쪽 아래에 길이 (사진 앱처럼). 브라우저가 앞부분만 받아 온다 (preload=metadata).
// 못 그리면 onError 로 알려 아이콘으로 바꾸게 한다. 감싸는 요소가 relative 여야 길이가 제자리에 붙는다.
export function VideoFrame({ id, className, onError }: { id: number; className?: string; onError: () => void }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  // 길이를 모르는 영상(일부 webm)은 Infinity — 그땐 안 보여준다
  const readDuration = (el: HTMLVideoElement) => Number.isFinite(el.duration) && setSeconds(Math.round(el.duration));
  return (
    <>
      <video
        src={`${downloadUrl(id, true)}#t=0.5`}
        preload="metadata"
        muted
        playsInline
        tabIndex={-1}
        aria-hidden
        onError={onError}
        onLoadedMetadata={(e) => readDuration(e.currentTarget)}
        // 서버가 그린 <video> 는 React 가 붙기 전에 이미 길이를 읽었을 수 있다 (그러면 이벤트가 안 온다)
        ref={(el) => {
          if (el && el.readyState >= 1) readDuration(el);
        }}
        className={`pointer-events-none object-cover ${className ?? ""}`}
      />
      {seconds !== null && (
        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1 text-micro tabular-nums text-white">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      )}
    </>
  );
}
