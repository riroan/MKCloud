"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { keepAwake } from "./keep-awake";
import { releaseUploadPreview } from "./local-previews";
import { forgetFile, keepFile, keepProgress, newUploadId, takeOver } from "./upload-store";
import { useToast } from "@/components/ui/toast";
import { beforeLogin, goingLogin, goLogin } from "@/lib/go-login";
import type { FileItem } from "@/lib/files";
import { quoted } from "@/lib/format";

export type Upload = {
  key: number;
  name: string;
  size: number;
  /** 0–1 */
  progress: number;
  status: "queued" | "uploading" | "waiting" | "error";
  error?: string;
  /** 다 올리기까지 남은 시간(초) 추정 — 아직 모르면 없음 */
  eta?: number;
  /** 사진이면 그 파일 — 올라가는 동안에도 그림으로 보이게 (local-previews.ts) */
  photo?: File;
};

export type UploadDone = { item: FileItem; duplicate: boolean; /** 휴지통에 있던 것을 되살렸다 */ restored?: boolean };

const GATHER_MS = 8000;

/** 이미 있는 파일을 올렸다고 알린다. 여러 개를 다시 보내면 하나로 모아서 — 하나씩 뜨면 폰 화면을 다 덮는다 */
export function useDuplicateToast(onShow?: (item: FileItem) => void) {
  const toast = useToast();
  const gathered = useRef({ at: 0, same: 0, restored: 0 });
  return (item: FileItem, restored?: boolean) => {
    const g = Date.now() - gathered.current.at < GATHER_MS ? gathered.current : { at: 0, same: 0, restored: 0 };
    gathered.current = { at: Date.now(), same: g.same + (restored ? 0 : 1), restored: g.restored + (restored ? 1 : 0) };
    const { same, restored: back } = gathered.current;
    const text =
      same + back === 1
        ? restored
          ? `${quoted(item.name, "은", "는")} 휴지통에 있던 파일이라 되살렸어`
          : `${quoted(item.name, "은", "는")} 이미 있는 파일이야 — 새로 올리지 않았어`
        : [same && `${same}개는 이미 있는 파일이라 새로 올리지 않았어`, back && `${back}개는 휴지통에 있던 거라 되살렸어`].filter(Boolean).join(" · ");
    toast(text, "ok", onShow && { label: "보기", onClick: () => onShow(item) }, "duplicate");
  };
}

// 저장은 됐는데 답을 못 들어 다시 보내면 "이미 있다" 고 온다 — 방금 만들어진 것이면 내가 올린 그것이다
const JUST_NOW_MS = 10 * 60_000;

// 한 번에 이만큼. 무턱대고 나란히 보내면 작은 쪽이 먼저 끝나 사진 순서가 뒤바뀐다 — 앞 파일보다 먼저 끝날 수
// 없을 때만 다음 것을 겹쳐 시작한다 (pump). 회선은 쉬지 않고 순서도 지켜진다
const CONCURRENCY = 3;
// 이보다 큰 파일은 조각으로 나눠 올린다 — 끊겨도 받은 데서 이어 올릴 수 있게
const CHUNKED_FROM = 8 * 1024 * 1024;
// 조각마다 답을 기다리는 동안 회선이 논다 — 금방 끝나면 다음 조각을 두 배로 키운다. 끊겨도 받은 데까지는 서버에 남아 잃는 것은 없다
const CHUNK_MAX = 64 * 1024 * 1024;
const GROW_UNDER_MS = 2000;
// 끊겼을 때 다시 시도하는 간격 (초). 다 쓰면 오류로 두고 사용자가 다시 누르게 한다
const RETRY_DELAYS = [1, 2, 4, 8, 15, 30, 30, 30];

const ERRORS: Record<string, string> = {
  quota_exceeded: "저장 공간이 부족해",
  disk_full: "서버 디스크가 꽉 찼어",
  invalid_name: "파일 이름을 읽을 수 없어",
};

type Job = {
  /** 기기에 맡길 때 쓰는 이름 (upload-store.ts) */
  id: string;
  kept?: "saving" | "saved" | "no";
  keepTries?: number;
  file: File;
  folderId: number | null;
  /** 조각 업로드의 서버 쪽 id — 있으면 이어 올릴 수 있다 */
  uploadId?: string;
  chunkSize?: number;
  /** 조각을 키웠다가 끊겼다 — 앞단이 큰 요청을 끊는 곳일 수 있으니 이 파일은 더 키우지 않는다 */
  steady?: boolean;
  attempts: number;
  /** 한 번이라도 끊겨 다시 보냈거나, 앱이 꺼졌다 이어 올리는 것 */
  resent?: boolean;
  /** 지금 올리는 중이면 아직 못 보낸 바이트 (0: 다 보내고 답을 기다린다) */
  left?: number;
  /** 끊겨서 다시 시도하기를 기다리는 중 */
  asleep?: boolean;
};

// 금방 끝나는 건 기기에 맡기지 않는다
const KEEP_AFTER_MS = 1500;
const KEEP_TRIES = 5;

// 작은 사진은 보내자마자 끝나서, 겹쳐 보내면 서버에 도착하는 순서를 믿을 수 없다 — 앞 것의 답을 기다린다
const TINY = 256 * 1024;
const isTinyPhoto = (job: Job) => job.file.size < TINY && job.file.type.startsWith("image/");
// 앞 파일이 끊겨 기다리는 동안은 뒤 파일도 기다린다 (순서). 이만큼 해도 안 되면 그 파일만의 문제로 보고 앞질러 간다
const HOLD_TRIES = 4;

class Fatal extends Error {}

const isLarge = (job: Job) => job.file.size > CHUNKED_FROM;

// 파일 업로드 대기열. 한 번에 2개씩, 파일마다 진행률을 알려준다.
// 작은 파일은 한 번에, 큰 파일은 8MB 조각으로 — 연결이 끊기면 자동으로 다시 붙어 이어 올린다.
class UploadQueue {
  uploads: Upload[] = [];
  private onDone: (done: UploadDone) => void = () => {};
  private device = "desktop";
  private folderId: number | null = null;

  private jobs = new Map<number, Job>();
  private waiting: number[] = [];
  private active = new Map<number, AbortController>();
  private listeners = new Set<() => void>();
  private nextKey = 1;

  configure(device: string, onDone: (done: UploadDone) => void, folderId: number | null) {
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
    keepAwake(uploads.some((u) => u.status !== "error"));
    this.listeners.forEach((l) => l());
  }

  private patch(key: number, data: Partial<Upload>) {
    this.set(this.uploads.map((u) => (u.key === key ? { ...u, ...data } : u)));
  }

  // 남은 시간 추정: 1초마다 진행 속도를 재서 부드럽게 섞는다 (순간 속도는 들쭉날쭉해서)
  private rates = new Map<number, { at: number; progress: number; rate: number }>();
  private progress(key: number, progress: number) {
    const now = performance.now();
    const last = this.rates.get(key);
    if (!last || progress < last.progress) {
      this.rates.set(key, { at: now, progress, rate: 0 });
      return this.patch(key, { progress });
    }
    if (now - last.at < 1000) return this.patch(key, { progress });
    const measured = (progress - last.progress) / ((now - last.at) / 1000);
    const rate = last.rate ? last.rate * 0.7 + measured * 0.3 : measured;
    this.rates.set(key, { at: now, progress, rate });
    this.patch(key, { progress, eta: rate > 0 ? (1 - progress) / rate : undefined });
  }

  /** itemId: 다 올라가 만들어진 항목 (취소·중복이면 없음) */
  private drop(key: number, itemId?: number) {
    const job = this.jobs.get(key);
    if (job) releaseUploadPreview(job.file, itemId);
    if (job?.kept === "saved") void forgetFile(job.id);
    this.jobs.delete(key);
    this.rates.delete(key);
    this.set(this.uploads.filter((u) => u.key !== key));
  }

  /** 지금 보고 있는 폴더(없으면 최상위)에 올린다 */
  add = (files: File[]) => this.addTo(files.map((file) => ({ file, folderId: this.folderId })));

  /** 파일마다 담을 폴더를 정해서 올린다 (폴더째 올리기) */
  addTo = (entries: { file: File; folderId: number | null }[]) =>
    this.enqueue(entries.map((entry) => ({ ...entry, id: newUploadId(), attempts: 0 })));

  private enqueue(jobs: Job[]) {
    const added = jobs.map((job) => {
      const { file } = job;
      const key = this.nextKey++;
      this.jobs.set(key, job);
      this.waiting.push(key);
      const photo = file.type.startsWith("image/") ? file : undefined;
      return { key, name: file.name, size: file.size, progress: 0, status: "queued" as const, photo };
    });
    this.set([...this.uploads, ...added]);
    this.pump();
    setTimeout(this.keepAll, KEEP_AFTER_MS);
  }

  // ─── 앱이 꺼져도 다음에 이어 올리게 기기에 맡기기 (upload-store.ts) ───
  private keeping = false;
  /** 아직 남은 것들을 차례로 맡긴다 — 여러 개를 한꺼번에 쓰면 폰이 버벅인다 */
  keepAll = async () => {
    if (this.keeping) return;
    this.keeping = true;
    void forgetFile(); // 지난번에 못 지운 것
    for (let job; (job = [...this.jobs.values()].find((j) => !j.kept)); ) {
      job.kept = "saving";
      const result = await keepFile(job);
      if (result === "failed") {
        job.keepTries = (job.keepTries ?? 0) + 1;
        job.kept = job.keepTries < KEEP_TRIES ? undefined : "no";
        // 지금은 계속 안 될 것이다 — 조금 뒤에, 또는 앱으로 돌아왔을 때 다시
        setTimeout(this.keepAll, KEEP_AFTER_MS * 4);
        break;
      }
      job.kept = result;
      if (result === "no") continue;
      // 맡기는 사이 끝났거나, 서버 쪽 번호를 받았을 수 있다
      if (![...this.jobs.values()].includes(job)) void forgetFile(job.id);
      else if (job.uploadId) void keepProgress(job.id, job.uploadId, job.chunkSize);
    }
    this.keeping = false;
  };

  /** 남은 것을 다 맡길 때까지 (못 맡기는 것은 빼고) */
  keepNow = async () => {
    const left = () => [...this.jobs.values()].some((j) => !j.kept || j.kept === "saving");
    while (left()) {
      void this.keepAll();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  private restored = false;
  /** 지난번에 올리다 만 것을 이어서 올린다. 몇 개인지 돌려준다 */
  restore = async (): Promise<number> => {
    if (this.restored) return 0;
    this.restored = true;
    const kept = await takeOver();
    if (kept.length) this.enqueue(kept.map((k) => ({ ...k, kept: "saved", attempts: 0, resent: true })));
    return kept.length;
  };

  cancel = (key: number) => {
    const job = this.jobs.get(key);
    this.active.get(key)?.abort();
    this.active.delete(key);
    this.waiting = this.waiting.filter((k) => k !== key);
    // 서버에 받아 둔 조각도 지운다
    if (job?.uploadId) void fetch(`/api/uploads/${job.uploadId}`, { method: "DELETE" }).catch(() => {});
    this.drop(key);
    this.pump();
  };

  retry = (key: number) => {
    const job = this.jobs.get(key);
    if (!job) return;
    job.attempts = 0;
    this.queue(key);
    this.patch(key, { status: "queued", error: undefined });
    this.pump();
  };

  private pump() {
    while (this.active.size < CONCURRENCY) {
      // 큰 파일은 오래 걸리니 작은 것들이 그 뒤에 줄 서지 않게 따로 센다
      const active = [...this.active.keys()].map((key) => ({ key, job: this.jobs.get(key)! })).filter(({ job }) => job);
      const blocked = (key: number, job: Job) =>
        active.some(({ key: other, job: b }) => {
          if (isLarge(b) !== isLarge(job)) return false;
          if (b.asleep) return other < key && b.attempts <= HOLD_TRIES;
          return isLarge(job) || isTinyPhoto(job) || job.file.size < (b.left ?? 0) * 1.5;
        });
      // 새치기는 없다 — 큰 것·작은 것 저마다 맨 앞 하나만 본다
      const first = (large: boolean) => this.waiting.findIndex((key) => isLarge(this.jobs.get(key)!) === large);
      const next = [first(false), first(true)].filter((i) => i >= 0 && !blocked(this.waiting[i], this.jobs.get(this.waiting[i])!)).sort((x, y) => x - y)[0] ?? -1;
      if (next < 0) return;
      const [key] = this.waiting.splice(next, 1);
      void this.run(key, this.jobs.get(key)!);
    }
  }

  /** 기다리던 자리로 되돌린다 — 먼저 고른 것이 앞에 */
  private queue(key: number) {
    this.waiting.push(key);
    this.waiting.sort((a, b) => a - b);
  }

  private async run(key: number, job: Job) {
    const abort = new AbortController();
    this.active.set(key, abort);
    job.left = job.file.size;
    this.patch(key, { status: "uploading" });
    try {
      const done = isLarge(job) ? await this.sendChunked(key, job, abort.signal) : await this.sendWhole(key, job, abort.signal);
      if (done.duplicate && !done.restored && job.resent && Date.now() - +new Date(done.item.createdAt) < JUST_NOW_MS) done.duplicate = false;
      this.active.delete(key);
      // 미리보기를 먼저 넘긴다 — 말풍선이 그려질 때 이미 있어야 깜빡이지 않는다
      releaseUploadPreview(job.file, done.duplicate ? undefined : done.item.id);
      await Promise.resolve();
      this.onDone(done);
      this.drop(key);
    } catch (e) {
      if (abort.signal.aborted) return; // 취소됨 — cancel() 이 정리했다
      if (!(e instanceof Fatal) && job.attempts < RETRY_DELAYS.length) return this.retryLater(key, job, abort.signal);
      this.active.delete(key);
      this.patch(key, { status: "error", eta: undefined, error: e instanceof Fatal ? e.message : "연결이 끊겼어" });
    }
    this.pump();
  }

  /** 연결 문제 — 잠깐 기다렸다가 받은 데서 이어 올린다 (연결이 돌아오면 바로) */
  private async retryLater(key: number, job: Job, signal: AbortSignal) {
    this.rates.delete(key); // 끊긴 동안은 속도에 넣지 않는다
    this.patch(key, { status: "waiting", eta: undefined });
    job.resent = true;
    const seconds = RETRY_DELAYS[job.attempts++];
    job.asleep = true;
    this.pump();
    await waitForRetry(seconds, signal);
    job.asleep = false;
    if (signal.aborted) return;
    // 곧바로 보내지 않고 줄에 다시 선다. 연결이 돌아오면 여럿이 한꺼번에 깨니, 다 깬 다음에 앞 것부터
    this.active.delete(key);
    this.queue(key);
    this.patch(key, { status: "queued" });
    setTimeout(() => this.pump());
  }

  // 본문을 그대로 보낸다 (multipart 아님) — 서버가 메모리에 올리지 않고 디스크로 흘려보낸다
  private send(method: string, url: string, body: Blob, signal: AbortSignal, onProgress: (loaded: number) => void, onSent?: () => void) {
    return new Promise<{ status: number; body: Record<string, unknown> | null }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      xhr.responseType = "json";
      xhr.upload.onprogress = (e) => onProgress(e.loaded);
      xhr.upload.onload = () => onSent?.();
      xhr.onload = () => resolve({ status: xhr.status, body: xhr.response });
      xhr.onerror = () => reject(new Error("network"));
      xhr.ontimeout = () => reject(new Error("network"));
      xhr.onabort = () => reject(new Error("aborted"));
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
      xhr.send(body);
    });
  }

  private fail(status: number, body: Record<string, unknown> | null): never {
    if (status === 401) {
      goLogin();
      throw new Fatal("로그인이 끝났어");
    }
    // 5xx·응답 없음은 일시적일 수 있으니 다시 시도, 4xx 와 507(디스크가 꽉 참)은 다시 해도 같다
    if ((status >= 500 && status !== 507) || status === 0) throw new Error("server");
    throw new Fatal(ERRORS[String(body?.error)] ?? "보내지 못했어");
  }

  /** 줄 서 있는 사이 다른 기기에서 그 폴더를 지웠다 — 버리지 않고 폴더 밖에 담는다 */
  private folderGone(job: Job, body: Record<string, unknown> | null) {
    if (body?.error !== "folder_not_found" || job.folderId === null) return false;
    job.folderId = null;
    return true;
  }

  private async sendWhole(key: number, job: Job, signal: AbortSignal): Promise<UploadDone> {
    const params = new URLSearchParams({ name: job.file.name, type: job.file.type, device: this.device });
    if (job.folderId !== null) params.set("folderId", String(job.folderId));
    const onProgress = (loaded: number) => {
      job.left = Math.max(0, job.file.size - loaded);
      this.progress(key, job.file.size ? loaded / job.file.size : 1);
      if (this.waiting.length) this.pump();
    };
    const res = await this.send("POST", `/api/files/upload?${params}`, job.file, signal, onProgress, () => {
      job.left = 0;
      this.pump();
    });
    if (this.folderGone(job, res.body)) return this.sendWhole(key, job, signal);
    if (res.status !== 201 || !res.body?.item) this.fail(res.status, res.body);
    return res.body as unknown as UploadDone;
  }

  private async sendChunked(key: number, job: Job, signal: AbortSignal): Promise<UploadDone> {
    const { file } = job;
    let offset = 0;
    if (!job.uploadId) {
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, type: file.type, size: file.size, device: this.device, folderId: job.folderId }),
        signal,
      });
      const body = await res.json().catch(() => null);
      if (this.folderGone(job, body)) return this.sendChunked(key, job, signal);
      if (!res.ok) this.fail(res.status, body);
      job.uploadId = body.id;
      job.chunkSize = body.chunkSize;
      if (job.kept === "saved") void keepProgress(job.id, job.uploadId, job.chunkSize);
    } else {
      // 이어 올리기: 서버가 어디까지 받았는지 묻는다
      const res = await fetch(`/api/uploads/${job.uploadId}`, { signal, cache: "no-store" });
      if (res.status === 404) {
        // 서버에 남은 게 없다 (며칠 방치됐거나 서버가 바뀜) → 처음부터
        job.uploadId = undefined;
        return this.sendChunked(key, job, signal);
      }
      const body = await res.json().catch(() => null);
      if (!res.ok) this.fail(res.status, body);
      if (body.item) return body; // 다 받았는데 그 답을 못 들었던 것
      offset = body.offset;
    }

    const small = job.chunkSize ?? CHUNKED_FROM;
    let chunkSize = small;
    let max = job.steady ? small : CHUNK_MAX;
    for (;;) {
      const chunk = file.slice(offset, offset + chunkSize);
      const base = offset;
      const began = performance.now();
      const res = await this.send("PATCH", `/api/uploads/${job.uploadId}?offset=${offset}`, chunk, signal, (loaded) =>
        this.progress(key, (base + loaded) / file.size),
      ).catch((e) => {
        if (chunkSize > small) job.steady = true;
        throw e;
      });
      if (res.status === 201 && res.body?.item) return res.body as unknown as UploadDone;
      if (res.status === 409 && typeof res.body?.offset === "number") {
        offset = res.body.offset; // 서버가 가진 위치로 맞춘다
        continue;
      }
      if (res.status === 413 && !res.body?.error && chunkSize > small) {
        // 앞단 프록시가 요청 크기를 막아 둔 곳 — 키우지 않고 간다
        chunkSize = max = small;
        continue;
      }
      if (res.status !== 200 || typeof res.body?.offset !== "number") this.fail(res.status, res.body);
      // 하나도 안 늘었으면 쉬지 않고 같은 조각을 되풀이하지 않게 실패로 센다
      if (res.body.offset <= base) throw new Error("stuck");
      job.attempts = 0; // 진행이 있었으니 재시도 횟수 초기화
      offset = res.body.offset;
      if (performance.now() - began < GROW_UNDER_MS) chunkSize = Math.min(chunkSize * 2, max);
      this.progress(key, offset / file.size);
    }
  }
}

// 재시도 전 대기 — 정해진 시간이 지나거나, 오프라인이었다가 연결이 돌아오거나 앱으로 돌아오면 바로 끝난다
function waitForRetry(seconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("online", done);
      document.removeEventListener("visibilitychange", onVisible);
      resolve();
    };
    // 다른 앱에 갔다 돌아왔을 때 — 멈춰 있던 만큼 더 기다리지 않는다
    const onVisible = () => document.visibilityState === "visible" && done();
    const timer = setTimeout(done, seconds * 1000);
    window.addEventListener("online", done);
    document.addEventListener("visibilitychange", onVisible);
    signal.addEventListener("abort", done, { once: true });
  });
}

// 채팅과 파일 보기가 같이 쓴다 — 올리는 중에 다른 보기로 넘어가도 진행이 그대로 보이고 취소할 수 있다
const queue = new UploadQueue();
beforeLogin(queue.keepNow);

const EMPTY: Upload[] = [];

export function useUploads(device: string, onDone: (done: UploadDone) => void, folderId: number | null = null) {
  const uploads = useSyncExternalStore(queue.subscribe, queue.getSnapshot, () => EMPTY);

  useEffect(() => {
    queue.configure(device, onDone, folderId);
  });

  const toast = useToast();
  useEffect(() => {
    void queue.restore().then((n) => n > 0 && toast(`올리다 만 파일 ${n}개를 이어서 올릴게`));
    // 다른 앱으로 넘어가면 언제 꺼질지 모른다 — 기다리지 않고 바로 맡긴다. 돌아왔을 때는 쓰다 만 것을 다시
    const onSwitch = () => void queue.keepAll();
    document.addEventListener("visibilitychange", onSwitch);
    return () => document.removeEventListener("visibilitychange", onSwitch);
  }, [toast]);

  // 보내는 중에 탭을 닫으려 하면 확인
  const busy = uploads.some((u) => u.status !== "error");
  useEffect(() => {
    if (!busy) return;
    // 로그인 화면으로 가는 것은 막지 않는다 — 파일은 맡겨 뒀다
    const warn = (e: BeforeUnloadEvent) => !goingLogin() && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return { uploads, add: queue.add, addTo: queue.addTo, cancel: queue.cancel, retry: queue.retry };
}
