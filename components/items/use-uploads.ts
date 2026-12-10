"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { goLogin } from "@/lib/go-login";
import type { FileItem } from "@/lib/files";

export type Upload = {
  key: number;
  name: string;
  size: number;
  /** 0–1 */
  progress: number;
  status: "queued" | "uploading" | "error";
  error?: string;
};

const CONCURRENCY = 2;

const ERRORS: Record<string, string> = {
  quota_exceeded: "저장 공간이 부족해",
  invalid_name: "파일 이름을 읽을 수 없어",
};

// 파일 업로드 대기열. 한 번에 2개씩, 파일마다 진행률을 알려준다.
// 본문을 그대로 보내므로(multipart 아님) 서버가 메모리에 올리지 않고 디스크로 흘려보낸다.
class UploadQueue {
  uploads: Upload[] = [];
  private onDone: (item: FileItem) => void = () => {};
  private device = "desktop";
  // 폴더 보기에서 올리면 그 폴더에 담는다
  private folderId: number | null = null;

  private files = new Map<number, File>();
  private folders = new Map<number, number | null>();
  private waiting: number[] = [];
  private active = new Map<number, XMLHttpRequest>();
  private listeners = new Set<() => void>();
  private nextKey = 1;

  configure(device: string, onDone: (item: FileItem) => void, folderId: number | null) {
    this.device = device;
    this.onDone = onDone;
    this.folderId = folderId;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.uploads;

  private set(uploads: Upload[]) {
    this.uploads = uploads;
    this.listeners.forEach((l) => l());
  }

  private patch(key: number, data: Partial<Upload>) {
    this.set(this.uploads.map((u) => (u.key === key ? { ...u, ...data } : u)));
  }

  private drop(key: number) {
    this.files.delete(key);
    this.folders.delete(key);
    this.set(this.uploads.filter((u) => u.key !== key));
  }

  add = (files: File[]) => {
    const added = files.map((file) => {
      const key = this.nextKey++;
      this.files.set(key, file);
      this.folders.set(key, this.folderId); // 고른 순간의 폴더 — 올라가는 동안 다른 폴더로 가도 바뀌지 않게
      this.waiting.push(key);
      return { key, name: file.name, size: file.size, progress: 0, status: "queued" as const };
    });
    this.set([...this.uploads, ...added]);
    this.pump();
  };

  cancel = (key: number) => {
    const xhr = this.active.get(key);
    if (xhr) return xhr.abort(); // onabort 가 정리
    this.waiting = this.waiting.filter((k) => k !== key);
    this.drop(key);
  };

  retry = (key: number) => {
    if (!this.files.has(key)) return;
    this.waiting.push(key);
    this.patch(key, { status: "queued", progress: 0, error: undefined });
    this.pump();
  };

  private pump() {
    while (this.active.size < CONCURRENCY && this.waiting.length > 0) {
      const key = this.waiting.shift()!;
      const file = this.files.get(key);
      if (file) this.start(key, file);
    }
  }

  private start(key: number, file: File) {
    const xhr = new XMLHttpRequest();
    this.active.set(key, xhr);
    const params = new URLSearchParams({ name: file.name, type: file.type, device: this.device });
    const folderId = this.folders.get(key) ?? null;
    if (folderId !== null) params.set("folderId", String(folderId));
    xhr.open("POST", `/api/files/upload?${params}`);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) this.patch(key, { progress: e.loaded / e.total });
    };
    const fail = (error: string) => {
      this.active.delete(key);
      this.patch(key, { status: "error", error });
      this.pump();
    };
    xhr.onload = () => {
      if (xhr.status === 201 && xhr.response?.item) {
        this.active.delete(key);
        this.onDone(xhr.response.item as FileItem);
        this.drop(key);
        this.pump();
      } else if (xhr.status === 401) {
        goLogin();
      } else {
        fail(ERRORS[xhr.response?.error] ?? "보내지 못했어");
      }
    };
    xhr.onerror = () => fail("연결이 끊겼어");
    xhr.onabort = () => {
      this.active.delete(key);
      this.drop(key);
      this.pump();
    };
    this.patch(key, { status: "uploading" });
    xhr.send(file);
  }
}

const EMPTY: Upload[] = [];

export function useUploads(device: string, onDone: (item: FileItem) => void, folderId: number | null = null) {
  const [queue] = useState(() => new UploadQueue());
  const uploads = useSyncExternalStore(queue.subscribe, queue.getSnapshot, () => EMPTY);

  useEffect(() => {
    queue.configure(device, onDone, folderId);
  });

  // 보내는 중에 탭을 닫으려 하면 확인
  const busy = uploads.some((u) => u.status !== "error");
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return { uploads, add: queue.add, cancel: queue.cancel, retry: queue.retry };
}
