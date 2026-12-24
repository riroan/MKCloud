// 올리던 파일을 이 기기에 잠깐 맡겨 둔다 (IndexedDB). 아이폰이 뒤에 있던 앱을 꺼 버리거나, 새 버전이 떠서 페이지가
// 다시 열려도 다음에 열 때 이어서 올리려고. 못 맡기는 환경이면 예전처럼 화면에 떠 있는 동안만 올린다.
//
// 탭이 여러 개면 저마다 올리는 중일 수 있다 — 주인 탭이 살아 있는 동안 쥐고 있는 잠금(Web Locks)을 보고,
// 주인이 사라진 것만 넘겨받는다. 그러지 않으면 새 탭을 열 때마다 같은 파일이 두 번 올라간다.

/** 다시 올리는 데 필요한 것 */
export type KeptUpload = { id: string; file: File; folderId: number | null; uploadId?: string; chunkSize?: number };
type Meta = Omit<KeptUpload, "file"> & { owner: string; at: number };

const DB = "mkcloud-uploads";
// 맡기려면 파일을 한 벌 더 써야 한다 — 아주 큰 건 폰 저장 공간을 잡아먹으니 두고 간다
const MAX_SIZE = 1024 ** 3;
// 오래된 건 잊었거나 마음이 바뀌었을 것이다
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

const tab = Math.random().toString(36).slice(2, 12);
const lockName = (owner: string) => `mkcloud-upload:${owner}`;
export const newUploadId = () => `${tab}-${Math.random().toString(36).slice(2, 12)}`;

const usable = () => typeof indexedDB !== "undefined" && typeof navigator !== "undefined" && "locks" in navigator;

let opened: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("files"); // 큰 것과 자주 바뀌는 것을 나눠 둔다
      req.result.createObjectStore("meta", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  opened.catch(() => (opened = undefined));
  return opened;
}

async function run<T>(mode: IDBTransactionMode, work: (files: IDBObjectStore, meta: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["files", "meta"], mode);
    const req = work(tx.objectStore("files"), tx.objectStore("meta"));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// 이 탭이 살아 있다는 표시 — 탭이 사라지면 브라우저가 알아서 푼다
let alive: Promise<void> | undefined;
const holdLock = () =>
  (alive ??= new Promise((resolve) => {
    void navigator.locks.request(lockName(tab), () => {
      resolve();
      return new Promise(() => {});
    });
  }));

/** 파일을 맡긴다. 못 맡겼으면 false */
export async function keepFile({ file, ...meta }: KeptUpload): Promise<boolean> {
  if (!usable() || file.size > MAX_SIZE) return false;
  try {
    const { quota = 0, usage = 0 } = (await navigator.storage?.estimate?.()) ?? {};
    if (quota && file.size > (quota - usage) / 4) return false;
    await holdLock();
    await run("readwrite", (files, metas) => {
      files.put(file, meta.id);
      metas.put({ ...meta, owner: tab, at: Date.now() } satisfies Meta);
    });
    return true;
  } catch {
    return false;
  }
}

/** 맡긴 뒤에 서버 쪽 번호를 받았다 — 다음에 받은 데서 이어 올리게 */
export async function keepProgress(id: string, uploadId: string | undefined, chunkSize: number | undefined) {
  await run("readwrite", (_, metas) => {
    const req = metas.get(id);
    req.onsuccess = () => {
      if (req.result) metas.put({ ...req.result, uploadId, chunkSize });
    };
  }).catch(() => {});
}

export async function forgetFile(id: string) {
  await run("readwrite", (files, metas) => {
    files.delete(id);
    metas.delete(id);
  }).catch(() => {});
}

/** 주인 없이 남은 것들을 넘겨받는다 (먼저 넣은 순서대로) */
export async function takeOver(): Promise<KeptUpload[]> {
  if (!usable()) return [];
  try {
    const any = await run<number>("readonly", (_, metas) => metas.count());
    if (!any) return [];
    await holdLock();
    // 탭 둘이 동시에 열려도 하나만 가져가게
    return await navigator.locks.request("mkcloud-upload-takeover", async () => {
      const { held = [] } = await navigator.locks.query();
      const living = new Set(held.map((l) => l.name));
      const metas = (await run<Meta[]>("readonly", (_, m) => m.getAll())) ?? [];
      const taken: KeptUpload[] = [];
      for (const meta of metas.filter((m) => !living.has(lockName(m.owner))).sort((a, b) => a.at - b.at)) {
        const file = Date.now() - meta.at < KEEP_MS ? await run<File>("readonly", (f) => f.get(meta.id)) : undefined;
        if (!file) {
          await forgetFile(meta.id);
          continue;
        }
        await run("readwrite", (_, m) => m.put({ ...meta, owner: tab }));
        taken.push({ id: meta.id, file, folderId: meta.folderId, uploadId: meta.uploadId, chunkSize: meta.chunkSize });
      }
      return taken;
    });
  } catch {
    return [];
  }
}
