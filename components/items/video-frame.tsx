"use client";

import { useEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/files";
import { clock } from "@/lib/format";
import { downloadUrl } from "./api";
import { useBroken } from "./use-broken";

const POSTER_WIDTH = 700;
const sending = new Set<number>();
const saved = new Set<number>();
// 못 남긴 것 — 재생하는 내내 다시 보내지 않게, 앱을 새로 열 때까지는 그만둔다
const failed = new Set<number>();

/** 지금 보이는 장면을 작은 그림으로 서버에 남긴다 — 다음부터는 영상을 열지 않고 그림만 받는다. 남겼으면 true */
export async function savePoster(item: FileItem, video: HTMLVideoElement): Promise<boolean> {
  if (saved.has(item.id)) return true;
  const { videoWidth: width, videoHeight: height, duration } = video;
  if (item.width !== null || sending.has(item.id) || failed.has(item.id)) return false;
  // 0.5초 지점으로 옮겨 간 뒤에만. 사파리는 먼저 0초 장면을 알리고 나서 옮기는데, 0초는 검은 화면일 때가 많다
  if (!width || !height || video.readyState < 2 || video.seeking || video.currentTime === 0) return false;
  sending.add(item.id);
  let ok = false;
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, POSTER_WIDTH / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    canvas.width = canvas.height = 0;
    if (!blob) return false;
    const params = new URLSearchParams({ width: String(width), height: String(height) });
    // 길이를 모르는 영상(일부 webm)은 Infinity
    if (Number.isFinite(duration)) params.set("duration", String(Math.round(duration)));
    ok = (await fetch(`/api/files/${item.id}/thumb?${params}`, { method: "PUT", body: blob })).ok;
    return ok;
  } catch {
    return false; // 못 남겨도 영상으로 보인다
  } finally {
    sending.delete(item.id);
    (ok ? saved : failed).add(item.id);
  }
}

// 영상의 첫 장면 + 왼쪽 아래에 길이 (사진 앱처럼). 저장해 둔 그림이 있으면 그것을, 없으면 화면 가까이 왔을 때
// 영상 앞부분만 받아(preload=metadata) 그리고 그림으로 남긴다. 못 그리면 onError 로 알려 아이콘으로 바꾸게 한다.
// 감싸는 요소가 relative 여야 길이가 제자리에 붙는다.
export function VideoFrame({ item, size = "md", className, style, onError }: { item: FileItem; size?: "md" | "sm"; className?: string; style?: React.CSSProperties; onError: () => void }) {
  const [justSaved, setJustSaved] = useState(false);
  const posterUrl = `/api/files/${item.id}/thumb?size=${size}`;
  const { failed: posterFailed, onError: onPosterError, ref: posterRef } = useBroken(item, posterUrl);
  const [read, setRead] = useState<number | null>(null);
  const seconds = item.duration ?? read;
  const poster = (item.width !== null || justSaved) && !posterFailed;

  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (poster || near || !box.current) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "300px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [poster, near]);

  const keep = (video: HTMLVideoElement) => void savePoster(item, video).then((ok) => ok && setJustSaved(true));
  const cover = `pointer-events-none object-cover ${className ?? ""}`;
  return (
    <>
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img draggable={false} ref={posterRef} src={posterUrl} alt="" loading="lazy" style={style} className={`bg-elevated ${cover}`} onError={onPosterError} />
      ) : near ? (
        <video
          src={`${downloadUrl(item.id, true)}#t=0.5`}
          preload="metadata"
          muted
          playsInline
          tabIndex={-1}
          aria-hidden
          onError={onError}
          onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setRead(Math.round(e.currentTarget.duration))}
          // 어느 쪽이 나중인지 브라우저마다 다르다 — 준비된 쪽에서 남긴다 (savePoster 가 가린다)
          onLoadedData={(e) => keep(e.currentTarget)}
          onSeeked={(e) => keep(e.currentTarget)}
          style={style}
          className={cover}
        />
      ) : (
        <span ref={box} style={style} className={`block bg-elevated ${className ?? ""}`} />
      )}
      {seconds !== null && (
        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1 text-micro tabular-nums text-white">
          {clock(seconds)}
        </span>
      )}
    </>
  );
}
