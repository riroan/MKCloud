// 파일 본문 저장소 (로컬 디스크 / k8s PVC). Node 전용.
// 경로: STORAGE_DIR/<userId>/<storeName>. storeName 은 서버가 만든 UUID 라 경로 조작 여지가 없다.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebStream } from "node:stream/web";

export function storageDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "./storage");
}

export function storagePath(userId: number, storeName: string): string {
  if (!/^[0-9a-f-]{36}$/.test(storeName)) throw new Error("bad storeName");
  return path.join(storageDir(), String(userId), storeName);
}

/** 아직 항목으로 등록되지 않은 본문이 머무는 곳. 등록이 안 끝난 채 남으면 며칠 뒤 치워진다 (lib/partial.ts sweepPartials) */
export function partialPath(userId: number, id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("bad upload id");
  return path.join(storageDir(), String(userId), "partial", id);
}

/** 받아 둔 본문을 항목의 자리로 */
export const placeStored = (userId: number, id: string, storeName: string) =>
  rename(/*turbopackIgnore: true*/ partialPath(userId, id), /*turbopackIgnore: true*/ storagePath(userId, storeName));

/** 등록하지 못했다 — 다시 등록할 수 있게 도로 */
export const unplaceStored = (userId: number, storeName: string, id: string) =>
  rename(/*turbopackIgnore: true*/ storagePath(userId, storeName), /*turbopackIgnore: true*/ partialPath(userId, id));

/** 저장하는 디스크에 실제로 남은 자리. 알 수 없으면 (아직 폴더가 없는 등) 제한하지 않는다 */
export async function freeBytes(): Promise<number> {
  try {
    const disk = await statfs(/*turbopackIgnore: true*/ storageDir());
    return disk.bavail * disk.bsize;
  } catch {
    return Infinity;
  }
}

/** 디스크가 꽉 차서 난 오류인지 — 다시 보내도 안 되니 연결 문제와 구분한다 */
export const isDiskFull = (e: unknown) => ["ENOSPC", "EDQUOT"].includes((e as NodeJS.ErrnoException | null)?.code ?? "");

export class TooLargeError extends Error {}

/** 요청 본문을 임시 자리(partialPath)로 흘려보냄. maxBytes 를 넘으면 지우고 TooLargeError. 저장한 크기와 내용의 SHA-256 을 돌려줌. */
export async function saveStream(
  body: ReadableStream<Uint8Array>,
  userId: number,
  id: string,
  maxBytes: number,
): Promise<{ size: number; hash: string }> {
  const target = partialPath(userId, id);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
  let written = 0;
  const digest = createHash("sha256");
  const meter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      written += chunk.length;
      if (written > maxBytes) cb(new TooLargeError());
      else {
        digest.update(chunk);
        cb(null, chunk);
      }
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as unknown as NodeWebStream), meter, createWriteStream(/*turbopackIgnore: true*/ target, { flags: "wx" }));
  } catch (e) {
    await rm(/*turbopackIgnore: true*/ target, { force: true });
    throw e;
  }
  return { size: written, hash: digest.digest("hex") };
}

export async function removeStored(userId: number, storeName: string): Promise<void> {
  await rm(/*turbopackIgnore: true*/ storagePath(userId, storeName), { force: true });
}

/** 디스크의 실제 크기. 파일이 없으면 null (DB 에는 있는데 본문이 사라진 경우). */
export async function storedSize(userId: number, storeName: string): Promise<number | null> {
  try {
    return (await stat(/*turbopackIgnore: true*/ storagePath(userId, storeName))).size;
  } catch {
    return null;
  }
}

/** 본문 읽기. 처음 읽을 때 연다 — 받는 쪽이 읽기도 전에 끊기면(HEAD 포함) 열린 파일이 남기 때문 */
export function readStored(
  userId: number,
  storeName: string,
  range?: { start: number; end: number },
  signal?: AbortSignal,
): ReadableStream<Uint8Array> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        reader ??= (
          Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ storagePath(userId, storeName), { ...range, signal })) as unknown as ReadableStream<Uint8Array>
        ).getReader();
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel: (reason) => reader?.cancel(reason),
    },
    { highWaterMark: 0 },
  );
}
