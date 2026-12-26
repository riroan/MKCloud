"use client";

import { useEffect, useRef } from "react";

type LaunchParams = { files?: readonly { kind: "file" | "directory"; getFile: () => Promise<File> }[] };
type LaunchQueue = { setConsumer: (consumer: (params: LaunchParams) => void) => void };

// 설정처럼 받지 않는 화면에 있을 때 온 것은 채팅·파일 화면으로 갈 때까지 들고 있는다
let receive: ((files: File[]) => void) | null = null;
let waiting: File[] = [];
let listening = false;
const KEY = "mkcloud-launched";

/** 새로고침하면 크롬이 마지막으로 연 파일을 다시 준다 — 또 올리지 않게 */
function resent(files: File[]): boolean {
  const mark = files.map((f) => [f.name, f.size, f.lastModified].join("/")).join("|");
  try {
    const before = sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, mark);
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return before === mark && entry?.type === "reload" && performance.now() < 5000;
  } catch {
    return false; // 저장소를 못 쓰는 창
  }
}

function listen() {
  const queue = (window as { launchQueue?: LaunchQueue }).launchQueue;
  if (listening || !queue) return;
  listening = true;
  queue.setConsumer(async ({ files = [] }) => {
    const got = await Promise.all(files.filter((f) => f.kind === "file").map((f) => f.getFile().catch(() => null)));
    const ready = got.filter((f) => f !== null);
    if (ready.length === 0 || resent(ready)) return;
    if (receive) receive(ready);
    else waiting.push(...ready);
  });
}

/** 맥에 설치한 앱에 파인더에서 "다음으로 열기" 하거나 독 아이콘에 끌어다 놓은 파일들을 받는다 (app/manifest.ts file_handlers, 크롬) */
export function useLaunchFiles(onFiles: (files: File[]) => void) {
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    const mine = (files: File[]) => {
      if (files.length > 0) latest.current(files);
    };
    receive = mine;
    listen();
    mine(waiting);
    waiting = [];
    return () => {
      if (receive === mine) receive = null;
    };
  }, []);
}
