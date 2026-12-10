"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload as UploadIcon } from "lucide-react";
import { goLogin } from "@/lib/go-login";

// 다른 기기에서 보낸 게 뜨기까지 걸리는 최대 시간
const POLL_MS = 3000;

/**
 * 다른 기기에서 바뀐 것 받아오기: 화면이 보이는 동안 몇 초마다 변경 여부(stamp)만 확인하고,
 * 달라졌으면 서버 컴포넌트를 다시 받아온다. 최신 stamp 를 담은 ref 와 refresh 를 돌려준다.
 */
export function useLiveRefresh(stamp: string) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const stampRef = useRef(stamp);
  useEffect(() => {
    stampRef.current = stamp;
  }, [stamp]);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/items/state", { cache: "no-store" });
        if (res.status === 401) return goLogin();
        if (!res.ok) return;
        const { stamp: latest } = await res.json();
        if (!stopped && latest !== stampRef.current) refresh();
      } catch {
        // 오프라인 — 다음 주기에 다시
      }
    };
    const timer = setInterval(check, POLL_MS);
    // 다른 앱에 갔다 돌아오면 바로 확인
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [refresh]);

  return { refresh, stampRef };
}

/** 화면 어디에든 파일을 끌어다 놓으면 onFiles 로. 끄는 중인지(dragging)를 돌려준다. */
export function useFileDrop(onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    let depth = 0;
    // 앱 안에서 항목을 끌어 폴더로 옮기는 것과 구분 — 컴퓨터의 파일일 때만
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      onFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFiles]);
  return dragging;
}

export function DropOverlay({ label }: { label: string }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-app/80 p-6 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-accent px-12 py-10 text-accent">
        <UploadIcon className="w-8 h-8" aria-hidden />
        <p className="text-title font-semibold">{label}</p>
      </div>
    </div>
  );
}

/** 붙여넣은 스크린샷은 이름이 전부 image.png — 구분되게 시각을 붙인다 */
export function nameClipboardFiles(files: File[]): File[] {
  const stampName = new Date().toLocaleString("sv-SE").replace(/:/g, ".");
  return files.map((f) => (f.name === "image.png" ? new File([f], `붙여넣은 이미지 ${stampName}.png`, { type: f.type }) : f));
}
