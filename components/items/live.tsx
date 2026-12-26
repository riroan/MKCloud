"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Upload as UploadIcon, WifiOff } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { goLogin } from "@/lib/go-login";

// 서버 푸시가 막힌 환경(응답을 모아 두는 프록시 등)에 대비한 느린 확인 주기
const FALLBACK_POLL_MS = 30_000;
const REFRESH_GATHER_MS = 40;
const REFRESH_GAP_MS = 400;
// 쉴 새 없이 바뀌면(사진 수십 장 올리기) 간격을 두 배씩 여기까지 늘린다
const REFRESH_GAP_MAX_MS = 1_600;

/**
 * 다른 기기에서 바뀐 것 받아오기. 서버가 변경을 바로 밀어준다 (SSE, /api/events) — 신호를 받으면
 * 서버 컴포넌트를 다시 받아온다. 연결이 끊겼다 다시 붙었을 때·다른 앱에서 돌아왔을 때는 그사이 놓친 게
 * 없는지 변경 여부(stamp)를 한 번 확인한다. refresh 를 돌려준다.
 */
export function useLiveRefresh(stamp: string) {
  const router = useRouter();
  // 한 번의 동작에 신호가 겹쳐 온다 (내가 부른 refresh + 서버가 미는 change), 사진 20장을 올리면 20번 온다
  // — 짧게 모았다가 한 번만 새로 받는다
  const pending = useRef<{ timer?: ReturnType<typeof setTimeout>; last: number; gap: number }>({ last: 0, gap: REFRESH_GAP_MS });
  const refresh = useCallback(() => {
    const p = pending.current;
    if (p.timer) return;
    p.gap = Date.now() - p.last < p.gap ? Math.min(p.gap * 2, REFRESH_GAP_MAX_MS) : REFRESH_GAP_MS;
    p.timer = setTimeout(
      () => {
        p.timer = undefined;
        p.last = Date.now();
        router.refresh();
      },
      Math.max(REFRESH_GATHER_MS, p.last + p.gap - Date.now()),
    );
  }, [router]);
  useEffect(() => {
    const p = pending.current;
    return () => {
      clearTimeout(p.timer);
      p.timer = undefined;
    };
  }, []);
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
        // 오프라인 — 다시 연결되면 확인
      }
    };

    let events: EventSource;
    let again: ReturnType<typeof setTimeout>;
    let wait = 2000;
    const connect = () => {
      events = new EventSource("/api/events");
      events.addEventListener("change", refresh);
      // (다시) 연결됐을 때: 끊겨 있던 동안의 변경을 놓쳤을 수 있다
      events.addEventListener("open", () => {
        wait = 2000;
        void check();
      });
      // 끊긴 것은 브라우저가 다시 잇지만, 배포 중의 502 같은 답을 받으면 영영 그만둔다 — 그때는 직접
      events.addEventListener("error", () => {
        if (stopped || events.readyState !== EventSource.CLOSED) return;
        clearTimeout(again);
        again = setTimeout(connect, wait);
        wait = Math.min(wait * 2, 30_000);
      });
    };
    connect();

    const timer = setInterval(check, FALLBACK_POLL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    // 뒤로 가면 예전에 받아 둔 목록이 보인다 — 그 목록이 자리 잡은 다음에 확인한다
    const onBack = () => setTimeout(check, 400);
    window.addEventListener("popstate", onBack);
    return () => {
      stopped = true;
      clearTimeout(again);
      events.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("popstate", onBack);
    };
  }, [refresh]);

  return refresh;
}

export const NOTHING_TO_UPLOAD = "올릴 파일이 없어 — 빈 폴더야";

export type DroppedFile = { file: File; /** 끌어 넣은 폴더 안에서의 경로 (폴더 이름들). 낱개 파일이면 빈 배열 */ dir: string[] };

// 끌어 넣은 항목(파일·폴더)을 파일 목록으로 펼친다. 폴더는 하위까지 따라 들어가 경로를 붙인다.
// unreadable: 읽지 못한 것의 수 (권한이 없거나, 아이클라우드에만 있고 맥에는 없는 파일)
async function readDropped(data: DataTransfer): Promise<{ files: DroppedFile[]; unreadable: number }> {
  const entries = Array.from(data.items)
    .map((item) => (item.kind === "file" ? item.webkitGetAsEntry?.() : null))
    .filter((e): e is FileSystemEntry => !!e);
  // 폴더 읽기를 지원하지 않는 브라우저 — 파일만
  if (entries.length === 0) return { files: Array.from(data.files).map((file) => ({ file, dir: [] })), unreadable: 0 };

  const files: DroppedFile[] = [];
  let unreadable = 0;
  const walk = async (entry: FileSystemEntry, dir: string[]): Promise<void> => {
    // 폴더에 딸려 온 .DS_Store·.git 같은 숨은 것은 올리지 않는다. 그것만 집어서 넣었으면 올리려는 것이다
    if (dir.length > 0 && isHiddenName(entry.name)) return;
    if (entry.isFile) {
      files.push({ file: await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)), dir });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries 는 한 번에 일부만 준다 — 빈 배열이 올 때까지 반복
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (batch.length === 0) break;
      for (const child of batch) await tryWalk(child, [...dir, entry.name]);
    }
  };
  // 하나를 못 읽어도 나머지는 올린다
  const tryWalk = (entry: FileSystemEntry, dir: string[]) => walk(entry, dir).catch(() => void unreadable++);
  for (const entry of entries) await tryWalk(entry, []);
  return { files, unreadable };
}

export const isHiddenName = (name: string) => name.startsWith(".");

/** 컴퓨터의 파일을 창에 끌어 넣기. onFiles 의 target 은 놓은 자리의 요소 (폴더 위에 놓았는지 알 수 있게) */
export function useFileDrop(onFiles: (files: DroppedFile[], target: EventTarget | null) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const toast = useToast();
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
      // dataTransfer 는 이벤트가 끝나면 비워지므로 항목 읽기를 바로 시작한다
      if (!e.dataTransfer) return;
      void readDropped(e.dataTransfer).then(({ files, unreadable }) => {
        if (unreadable > 0) toast(`${unreadable}개는 읽지 못해서 빠졌어`, "error");
        else if (files.length === 0) toast(NOTHING_TO_UPLOAD, "error");
        onFiles(files, e.target);
      });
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
  }, [onFiles, toast]);
  return dragging;
}

const subscribeOnline = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

/** 인터넷이 끊기면 필터 줄 아래에 알린다 — 다시 붙으면 저절로 사라지고 올리던 건 이어서 */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      // 아래에 두면 방금 쓴 글을 가린다. 위치는 globals.css (도구 줄의 높이가 화면마다 다르다)
      className="offline-banner pointer-events-none fixed inset-x-0 z-40 mx-auto flex w-fit items-center gap-2 rounded-full bg-text px-4 py-2 text-caption font-semibold text-app shadow-float"
    >
      <WifiOff className="w-4 h-4" aria-hidden />
      오프라인 — 다시 연결되면 이어서 할게
    </div>
  );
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
