"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { api } from "@/components/items/api";
import type { FileItem } from "@/lib/files";

// 보낼 글 보관함. 화면(컴포넌트) 밖에 두고 기기에도 적어 둔다 — 보내는 중에 파일 보기로 넘어가거나
// 아이폰이 뒤에 있던 앱을 닫아 버려도 쓴 글이 사라지지 않고, 다음에 열 때 이어서 보낸다.
// 한 번에 하나씩 보내 순서를 지킨다. 같은 글을 다시 보내도 서버가 key 로 알아보고 한 번만 저장한다.

export type PendingNote = {
  key: string;
  text: string;
  device: string;
  status: "sending" | "failed";
  /** 서버가 받지 않겠다고 한 이유 — 저절로 다시 보내지 않는다. 없으면 연결 문제라 계속 시도한다 */
  rejected?: string;
};

const STORE_KEY = "mkcloud-outbox";
const RETRY_MS = 10_000;
const EMPTY: PendingNote[] = [];

let notes: PendingNote[] = EMPTY;
let loaded = false;
let running = false;
const listeners = new Set<() => void>();
let onSent: ((item: FileItem) => void) | null = null;

type Stored = Pick<PendingNote, "key" | "text" | "device">;

function readStored(): Stored[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((n) => typeof n?.key === "string" && typeof n?.text === "string") : [];
  } catch {
    return [];
  }
}

// 탭이 여러 개면 보관함을 같이 쓴다 — 통째로 덮지 않고 그때그때 읽어서 한 건만 고친다
// 이 탭이 보관함에서 본 적 있는 key — 저장이 막힌 환경에서 "없어졌다" 고 잘못 알지 않게
const stored = new Set<string>();

function editStored(edit: (list: Stored[]) => Stored[]) {
  try {
    const next = edit(readStored());
    if (next.length) localStorage.setItem(STORE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORE_KEY);
  } catch {
    // 저장이 막힌 환경 — 화면에 떠 있는 동안만 기억한다
  }
}

function set(next: PendingNote[]) {
  notes = next.length ? next : EMPTY;
  listeners.forEach((l) => l());
}

const patch = (key: string, change: Partial<PendingNote>) => set(notes.map((n) => (n.key === key ? { ...n, ...change } : n)));

async function flush() {
  if (running) return;
  running = true;
  try {
    for (let note; (note = notes.find((n) => n.status === "sending")); ) {
      const { key, text, device } = note;
      // 그사이 다른 탭이 보냈거나 지웠으면 건너뛴다
      if (stored.has(key) && !readStored().some((n) => n.key === key)) {
        discard(key);
        continue;
      }
      try {
        const { item } = await api<{ item: FileItem }>("/api/notes", "POST", { text, device, key });
        onSent?.(item);
        discard(key);
      } catch (e) {
        const reason = (e as Error).message;
        // fetch 자체가 실패하면 TypeError. 로그인이 끝났거나 서버가 잠깐 죽은 것도 나중에 다시 보내면 된다
        if (e instanceof TypeError || reason === "unauthenticated" || reason === "failed") {
          set(notes.map((n) => (n.status === "sending" ? { ...n, status: "failed" as const } : n)));
          return;
        }
        patch(key, { status: "failed", rejected: reason });
      }
    }
  } finally {
    running = false;
  }
}

/** 연결 문제로 멈춘 것들을 다시 */
function resume() {
  if (document.visibilityState !== "visible" || !notes.some((n) => n.status === "failed" && !n.rejected)) return;
  set(notes.map((n) => (n.rejected ? n : { ...n, status: "sending" })));
  void flush();
}

export function enqueue(text: string, device: string) {
  const note = { key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`, text, device };
  editStored((list) => [...list, note]);
  if (readStored().some((n) => n.key === note.key)) stored.add(note.key);
  // 연결 문제로 멈춘 앞의 글부터 — 순서가 뒤집히지 않게
  set([...notes.map((n) => (n.rejected ? n : { ...n, status: "sending" as const })), { ...note, status: "sending" }]);
  void flush();
}

export function retryNote(key: string) {
  patch(key, { status: "sending", rejected: undefined });
  void flush();
}

export function discard(key: string) {
  editStored((list) => list.filter((n) => n.key !== key));
  set(notes.filter((n) => n.key !== key));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** 연결이 돌아오면 저절로 다시 보낸다. 어느 화면에 있든 — 글을 보내고 파일 화면으로 넘어가 있을 수도 있다 (layout 에 둔다) */
export function OutboxSender() {
  useEffect(() => {
    if (!loaded) {
      loaded = true;
      const kept = readStored().filter((s) => !notes.some((n) => n.key === s.key));
      kept.forEach((n) => stored.add(n.key));
      if (kept.length) set([...kept.map((s) => ({ ...s, status: "failed" as const })), ...notes]);
    }
    resume();
    const timer = setInterval(resume, RETRY_MS);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return null;
}

/** 아직 못 보낸 글들 */
export function useOutbox(handleSent: (item: FileItem) => void): PendingNote[] {
  const latest = useRef(handleSent);
  useEffect(() => {
    latest.current = handleSent;
  });
  useEffect(() => {
    const handler = (item: FileItem) => latest.current(item);
    onSent = handler;
    return () => {
      if (onSent === handler) onSent = null;
    };
  }, []);
  return useSyncExternalStore(subscribe, () => notes, () => EMPTY);
}
