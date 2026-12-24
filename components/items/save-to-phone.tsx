"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { LoaderCircle, Share } from "lucide-react";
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

// 폰에서 사진·영상을 사진 앱에 저장 — 공유 시트의 "이미지 저장"·"비디오 저장" (내려받기는 '파일' 앱으로 간다)
export function SaveToPhone({ items, className }: { items: FileItem[]; className?: string }) {
  const supported = useSyncExternalStore(noopSubscribe, canShareFiles, () => false);
  const ready = useRef<{ key: string; files: File[] } | null>(null);
  const toast = useToast();
  // 받는 중이면 몇 개나 받았는지 — 여러 장이면 몇 초 걸린다
  const [loaded, setLoaded] = useState<number | null>(null);
  const attempt = useRef(0);
  // 공유하려면 통째로 메모리에 받아야 해서, 아주 큰 영상은 내려받기로
  if (!supported || items.reduce((n, i) => n + i.size, 0) > SHARE_LIMIT) return null;
  const key = items.map((i) => i.id).join(",");
  const share = async () => {
    const mine = ++attempt.current;
    try {
      if (ready.current?.key !== key) {
        setLoaded(0);
        const files = await Promise.all(
          items.map(async (item) => {
            const res = await fetch(downloadUrl(item.id));
            if (!res.ok) throw new Error(String(res.status));
            const blob = await res.blob();
            // 하나가 실패해 그만둔 뒤에도 나머지는 계속 받아진다 — 그건 세지 않는다
            setLoaded((n) => (n === null || mine !== attempt.current ? n : n + 1));
            return new File([blob], item.name, { type: inlineType(item.name) ?? blob.type });
          }),
        );
        ready.current = { key, files };
      }
      setLoaded(null);
      await navigator.share({ files: ready.current.files });
    } catch (e) {
      setLoaded(null);
      if (e instanceof DOMException && e.name === "AbortError") return; // 공유 시트를 그냥 닫음
      // 받는 사이 '누른 직후' 가 지나 사파리가 막았다 — 받아 둔 걸로 다시 누르면 된다
      if (e instanceof DOMException && e.name === "NotAllowedError" && ready.current?.key === key) toast("준비됐어 — 한 번 더 눌러줘");
      else toast("공유하지 못했어", "error");
    }
  };
  return (
    <button
      data-save
      type="button"
      aria-label={items.length > 1 ? `사진 ${items.length}장 사진 앱에 저장·공유` : "사진 앱에 저장·공유"}
      title="사진 앱에 저장·공유"
      className={`${iconButtonClass} ${className ?? ""}`}
      aria-busy={loaded !== null}
      disabled={loaded !== null}
      onClick={share}
    >
      {loaded === null ? (
        <Share className="w-4.5 h-4.5" aria-hidden />
      ) : items.length > 1 ? (
        <span className="text-micro font-semibold tabular-nums text-accent">
          {loaded}/{items.length}
        </span>
      ) : (
        <LoaderCircle className="h-4.5 w-4.5 animate-spin text-accent" aria-hidden />
      )}
    </button>
  );
}
