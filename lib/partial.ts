// 조각 업로드(이어 올리기)의 임시 저장 — STORAGE_DIR/<userId>/partial/<id> 에 조각을 이어 붙이고,
// 다 차면 본 저장 위치로 옮긴다 (lib/ingest.ts registerStored). 한 번에 받는 본문도 등록 전까지 여기 있는다. 메타데이터는 옆의 <id>.json. 서버 전용.
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import { partialPath, storageDir } from "@/lib/storage";

export type PartialMeta = {
  name: string;
  mime: string;
  size: number;
  device: string;
  folderId: number | null;
};

const ID = /^[0-9a-f-]{36}$/;
// 이만큼 소식이 없는 것은 버린다 — 기기에 맡겨 둔 것(components/items/upload-store.ts)과 같은 기간
const STALE_MS = 3 * 24 * 60 * 60 * 1000;
export const CHUNK_BYTES = 8 * 1024 * 1024;

function dir(userId: number): string {
  return path.join(storageDir(), String(userId), "partial");
}

function paths(userId: number, id: string) {
  const data = partialPath(userId, id);
  return { data, meta: `${data}.json` };
}

export async function createPartial(userId: number, meta: PartialMeta): Promise<string> {
  const id = randomUUID();
  const p = paths(userId, id);
  await mkdir(/*turbopackIgnore: true*/ dir(userId), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ p.meta, JSON.stringify(meta));
  await writeFile(/*turbopackIgnore: true*/ p.data, "");
  return id;
}

export async function partialMeta(userId: number, id: string): Promise<PartialMeta | null> {
  if (!ID.test(id)) return null;
  return readFile(/*turbopackIgnore: true*/ paths(userId, id).meta, "utf8").then(
    (text) => JSON.parse(text) as PartialMeta,
    () => null,
  );
}

/** 지금까지 받은 크기와 메타데이터. 없는 업로드면 null. */
export async function partialInfo(userId: number, id: string): Promise<{ meta: PartialMeta; offset: number } | null> {
  if (!ID.test(id)) return null;
  const p = paths(userId, id);
  try {
    const [meta, info] = await Promise.all([readFile(/*turbopackIgnore: true*/ p.meta, "utf8"), stat(/*turbopackIgnore: true*/ p.data)]);
    return { meta: JSON.parse(meta) as PartialMeta, offset: info.size };
  } catch {
    return null;
  }
}

/**
 * offset 자리부터 조각을 쓰고 새 크기를 돌려준다. 선언한 크기를 넘는 부분은 받지 않는다.
 * 끝에 덧붙이지 않고 자리를 정해 쓴다 — 끊긴 줄 알고 다시 보낸 조각이 앞 요청의 남은 것과 겹쳐도 같은 자리에 같은 내용이 덮일 뿐이다.
 */
export async function appendChunk(userId: number, id: string, body: ReadableStream<Uint8Array>, offset: number, size: number): Promise<number> {
  const p = paths(userId, id);
  let written = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      written += chunk.length;
      if (offset + written > size) cb(new Error("chunk exceeds declared size"));
      else cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as unknown as NodeWebStream), limit, createWriteStream(/*turbopackIgnore: true*/ p.data, { flags: "r+", start: offset }));
  } catch (e) {
    // 도중에 끊기면 받은 데까지만 남는다 — 클라이언트가 offset 을 다시 물어 거기서 이어 보낸다.
    // 디스크에 쓰지 못한 것은 다르다. 조용히 넘기면 받는 쪽은 "0바이트 받았다" 고만 답하고, 보내는 쪽은 같은 조각을 끝없이 다시 보낸다
    if (["open", "write"].includes((e as NodeJS.ErrnoException).syscall ?? "")) throw e;
  }
  return (await stat(/*turbopackIgnore: true*/ p.data)).size;
}

/** 다 받은 조각 파일의 SHA-256. 몇 GB 면 수십 초 걸린다 */
export async function hashPartial(userId: number, id: string): Promise<string> {
  const p = paths(userId, id);
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(/*turbopackIgnore: true*/ p.data)) digest.update(chunk as Buffer);
  return digest.digest("hex");
}

export async function removePartial(userId: number, id: string): Promise<void> {
  if (!ID.test(id)) return;
  const p = paths(userId, id);
  await rm(/*turbopackIgnore: true*/ p.data, { force: true });
  await rm(/*turbopackIgnore: true*/ p.meta, { force: true });
}

/** 오래 방치된 것 정리 (새 업로드를 시작할 때 호출) */
export async function sweepPartials(userId: number, now = Date.now()): Promise<void> {
  let names: string[];
  try {
    names = await readdir(/*turbopackIgnore: true*/ dir(userId));
  } catch {
    return;
  }
  // 메타데이터는 처음에 한 번만 쓴다 — 오래 올리는 중인 것의 것을 지우지 않게 본문이 언제 바뀌었는지로 함께 본다
  for (const id of new Set(names.map((name) => name.replace(/\.json$/, "")))) {
    const p = { data: path.join(dir(userId), id), meta: path.join(dir(userId), `${id}.json`) };
    try {
      const last = await stat(/*turbopackIgnore: true*/ p.data).catch(() => stat(/*turbopackIgnore: true*/ p.meta));
      if (now - last.mtimeMs <= STALE_MS) continue;
      await rm(/*turbopackIgnore: true*/ p.data, { force: true });
      await rm(/*turbopackIgnore: true*/ p.meta, { force: true });
    } catch {
      // 그사이 사라짐
    }
  }
}

/** 끝나지 않은 조각 업로드가 차지한 크기 (저장 한도 계산용) */
export async function partialBytes(userId: number): Promise<number> {
  let total = 0;
  try {
    for (const name of await readdir(/*turbopackIgnore: true*/ dir(userId))) {
      if (name.endsWith(".json")) continue;
      total += (await stat(/*turbopackIgnore: true*/ path.join(dir(userId), name))).size;
    }
  } catch {
    // 폴더 없음
  }
  return total;
}
