"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Share } from "lucide-react";
import { iconButtonClass } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { inlineType } from "@/lib/file-kind";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";

const noopSubscribe = () => () => {};
// ponytail: 폰 메모리에 통째로 올리는 방식이라 상한을 둔다 — 넘으면 내려받기
export const SHARE_LIMIT = 300 * 1024 * 1024;
// 폰(터치)이고 파일 공유가 되는 브라우저인지 — 맥에서는 그냥 내려받기가 낫다
const canShareFiles = () =>
  !!navigator.canShare &&
  matchMedia("(pointer: coarse)").matches &&
  navigator.canShare({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] });

// 공유하려고 받아 둔 것. 큰 영상은 수백 MB 라 마지막 하나만 쥐고 있고, 공유가 끝나면 놓는다 (폰 메모리)
let ready: { key: string; files: File[] } | null = null;

/** 얼마나 받았는지 알 수 있고 도중에 그만둘 수 있게 받는다 */
function getBlob(url: string, signal: AbortSignal, onProgress: (loaded: number) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.responseType = "blob";
    xhr.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status === 200 ? resolve(xhr.response) : reject(new Error(String(xhr.status))));
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Error("aborted"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send();
  });
}

// 폰에서 사진·영상을 사진 앱에 저장 — 공유 시트의 "이미지 저장"·"비디오 저장" (내려받기는 '파일' 앱으로 간다)
export function SaveToPhone({ items, className }: { items: FileItem[]; className?: string }) {
  const supported = useSyncExternalStore(noopSubscribe, canShareFiles, () => false);
  const toast = useToast();
  // 받는 중이면 얼마나 받았는지 (%)
  const [percent, setPercent] = useState<number | null>(null);
  const loading = useRef<AbortController | null>(null);
  // 크게 보기를 닫거나 다른 화면으로 가면 그만 받는다
  useEffect(() => () => loading.current?.abort(), []);
  // 공유하려면 통째로 메모리에 받아야 해서, 아주 큰 영상은 내려받기로
  const total = items.reduce((n, i) => n + i.size, 0);
  if (!supported || total > SHARE_LIMIT) return null;
  const key = items.map((i) => i.id).join(",");
  const share = async () => {
    if (loading.current) return loading.current.abort();
    const abort = new AbortController();
    try {
      if (ready?.key !== key) {
        loading.current = abort;
        ready = null;
        setPercent(0);
        const loaded = items.map(() => 0);
        const files = await Promise.all(
          items.map(async (item, i) => {
            const blob = await getBlob(downloadUrl(item.id), abort.signal, (n) => {
              loaded[i] = n;
              if (!abort.signal.aborted) setPercent(Math.min(99, Math.floor((loaded.reduce((a, b) => a + b, 0) / Math.max(1, total)) * 100)));
            });
            return new File([blob], item.name, { type: inlineType(item.name) ?? blob.type });
          }),
        );
        ready = { key, files };
        loading.current = null;
      }
      setPercent(null);
      await navigator.share({ files: ready.files });
      ready = null;
    } catch (e) {
      const stopped = abort.signal.aborted;
      abort.abort(); // 하나가 실패했으면 나머지도 그만 받는다
      loading.current = null;
      setPercent(null);
      if (stopped) return;
      if (e instanceof DOMException && e.name === "AbortError") return; // 공유 시트를 그냥 닫음
      // 받는 사이 '누른 직후' 가 지나 사파리가 막았다 — 받아 둔 걸로 다시 누르면 된다
      if (e instanceof DOMException && e.name === "NotAllowedError" && ready?.key === key) toast("준비됐어 — 한 번 더 눌러줘");
      else toast("공유하지 못했어", "error");
    }
  };
  const label = items.length > 1 ? `사진 ${items.length}장 사진 앱에 저장·공유` : "사진 앱에 저장·공유";
  return (
    <button
      data-save
      type="button"
      aria-label={percent === null ? label : `${percent}% 받음 — 그만 받기`}
      title={percent === null ? label : "그만 받기"}
      className={`${iconButtonClass} ${className ?? ""}`}
      aria-busy={percent !== null}
      onClick={share}
    >
      {percent === null ? (
        <Share className="w-4.5 h-4.5" aria-hidden />
      ) : (
        <span className="text-micro font-semibold tabular-nums text-accent">{percent}%</span>
      )}
    </button>
  );
}
