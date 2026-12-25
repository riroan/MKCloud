// 새 항목 받기 (서버 전용) — 화면에서 올리기, 조각 업로드, 단축어(/api/inbox)가 같이 쓴다.
// 저장 한도 확인 · 같은 내용 중복 방지 · 같은 이름 피하기를 한곳에서.
import { createHash, randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { fileKind } from "@/lib/file-kind";
import { imageSize, thumbnail } from "@/lib/thumb";
import { FILE_SELECT, getUsage, toFileItem, type FileItem } from "@/lib/files";
import { cut, numberedName } from "@/lib/names";
import { NOTE_MAX } from "@/lib/note";
import { removePartial } from "@/lib/partial";
import { purgeExpiredTrash } from "@/lib/purge";
import { isDiskFull, partialPath, placeStored, saveStream, storedSize, TooLargeError, unplaceStored } from "@/lib/storage";

export type Ingested = { item: FileItem; duplicate: boolean; /** 휴지통에 있던 같은 것을 되살렸다 */ restored?: boolean };

// 휴지통을 열지 않아도 기간이 지난 것이 자리를 차지하고 있지 않게, 자리를 따질 때 가끔 치운다
const tidied = new Map<number, number>();
async function tidyTrash(userId: number) {
  if (Date.now() - (tidied.get(userId) ?? 0) < 6 * 3_600_000) return;
  tidied.set(userId, Date.now());
  await purgeExpiredTrash(userId).catch(() => {}); // 못 치워도 받는 데는 지장 없다
}

/** 새 파일이 들어갈 자리가 있는지. 없으면 왜 없는지 알린다. pending: 올리는 중인 것이 앞으로 차지할 한도 */
export async function checkRoom(userId: number, size: number, pending = 0): Promise<number> {
  await tidyTrash(userId);
  const usage = await getUsage(userId);
  const quota = usage.quota - usage.used - usage.trash;
  if (size > quota - pending) throw new ApiError(413, "quota_exceeded");
  if (size > usage.capacity - usage.used - usage.trash) throw diskFull();
  return quota;
}

export const diskFull = () => new ApiError(507, "disk_full");

/** 같은 폴더에 같은 이름이 있으면 "이름 (1).ext" 처럼 번호를 붙인 이름 */
async function freeName(userId: number, folderId: number | null, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const taken = new Set(
    (
      await prisma.file.findMany({
        where: { userId, folderId, deletedAt: null, name: { startsWith: base } },
        select: { name: true },
      })
    ).map((f) => f.name),
  );
  return numberedName(name, taken);
}

// 받은 순서대로 하나씩 등록한다 — 여러 장을 이어 보낼 때 순서가 뒤바뀌거나, 동시에 온 같은 이름·같은 내용이 서로를 못 보는 일이 없게
const turns = new Map<number, Promise<unknown>>();
export function inTurn<T>(userId: number, work: () => Promise<T>): Promise<T> {
  const mine = (turns.get(userId) ?? Promise.resolve()).then(work, work);
  turns.set(userId, mine);
  return mine;
}

/** 같은 storeName 으로 이미 등록된 항목. 등록은 됐는데 본문을 옮기지 못했으면 받아 둔 것(bodyId)으로 채운다 */
export async function registered(userId: number, storeName: string, bodyId: string): Promise<FileItem | null> {
  const row = await prisma.file.findFirst({ where: { userId, storeName }, select: FILE_SELECT });
  if (!row) return null;
  if (row.text === null && (await storedSize(userId, storeName)) === null) await placeStored(userId, bodyId, storeName).catch(() => {});
  return toFileItem(row);
}

/** 본문을 제자리로 옮기고 등록하기 직전에 서버가 꺼졌으면, 등록만 다시 할 수 있게 받아 둔 자리로 되돌린다 */
export async function recoverPlaced(userId: number, id: string, size: number): Promise<boolean> {
  if ((await storedSize(userId, id)) !== size) return false;
  return unplaceStored(userId, id, id).then(
    () => true,
    () => false,
  );
}

/**
 * 받아 둔 본문(bodyId, lib/storage.ts partialPath)을 항목으로 등록한다.
 * 같은 폴더에 같은 내용(SHA-256 + 크기)이 이미 있으면 새 본문은 지우고 기존 항목을 돌려준다
 * (휴지통에 있었다면 복원). 그렇지 않으면 이름이 겹치지 않게 등록.
 * 등록하지 못하면 본문은 받아 둔 자리에 그대로 있다 — 몇 GB 를 다시 보내지 않고 등록만 다시 하게.
 */
export async function registerStored(input: {
  userId: number;
  bodyId: string;
  storeName: string;
  name: string;
  size: number;
  hash: string;
  mime: string;
  device: string;
  folderId: number | null;
  /** 같은 내용이 있어도 새로 저장한다 */
  always?: boolean;
  /** 실패하면 받아 둔 본문을 지우는 길 (조각 업로드는 남겨 두고 등록만 다시 한다) */
  once?: boolean;
}): Promise<Ingested> {
  const { userId, bodyId, storeName, size, hash } = input;
  // 올리는 사이 다른 기기에서 폴더를 지웠으면 폴더 밖에 둔다
  const folder = input.folderId && (await prisma.folder.findFirst({ where: { id: input.folderId, userId }, select: { id: true } }));
  const folderId = folder ? folder.id : null;
  const twin = {
    // 같은 폴더 안에서만 중복으로 본다 — 다른 폴더에도 같은 파일을 두고 싶을 수 있다
    // 빈 파일은 내용이 모두 같다 — 이름까지 같을 때만 (__init__.py, .gitkeep 같은 것들)
    where: { userId, hash, size: BigInt(size), text: null, folderId, ...(size === 0 && { name: input.name }) },
    select: { id: true, name: true, storeName: true, deletedAt: true },
    orderBy: [{ deletedAt: "asc" }, { id: "desc" }], // 휴지통 아닌 것 우선
  } satisfies Prisma.FileFindManyArgs;
  // DB 는 대소문자와 이모지를 가리지 않는다 (Makefile = makefile, 😀 = 🚀)
  const same = input.always
    ? null
    : size === 0
      ? (await prisma.file.findMany(twin)).find((f) => f.name === input.name)
      : await prisma.file.findFirst(twin);
  if (same) {
    const item = same.deletedAt
      ? await prisma.file.update({ where: { id: same.id }, data: { deletedAt: null }, select: FILE_SELECT })
      : await prisma.file.findUniqueOrThrow({ where: { id: same.id }, select: FILE_SELECT });
    // 목록에는 있는데 디스크에서 본문이 사라졌던 것이면 (백업에서 되살린 뒤 등) 새로 받은 것으로 채운다
    if ((await storedSize(userId, same.storeName)) === null) await placeStored(userId, bodyId, same.storeName);
    return { item: toFileItem(item), duplicate: true, ...(same.deletedAt && { restored: true }) };
  }
  const name = await freeName(userId, folderId, input.name);
  const kind = fileKind(name);
  const dims = kind === "image" ? await imageSize(partialPath(userId, bodyId)) : null;
  await placeStored(userId, bodyId, storeName);
  const create = (folderId: number | null) =>
    prisma.file.create({
      data: {
        userId,
        name,
        storeName,
        size: BigInt(size),
        hash,
        ...dims,
        mime: input.mime.slice(0, 255) || "application/octet-stream",
        kind,
        device: input.device,
        folderId,
      },
      select: FILE_SELECT,
    });
  let file;
  try {
    file = await create(folderId).catch((e) => {
      // 확인한 바로 뒤에 폴더가 지워졌다 (외래 키 위반)
      if (e?.code === "P2003" && folderId !== null) return create(null);
      throw e;
    });
  } catch (e) {
    // 저장은 됐는데 DB 의 답만 끊긴 것일 수 있다. undefined = 그것도 확인하지 못했다
    const item = await registered(userId, storeName, bodyId).catch(() => undefined);
    if (item) return { item, duplicate: false };
    // 다시 물어 올 길이 없는 본문은 모르면 제자리에 둔다 — 주인 없는 파일이 본문 없는 항목보다 낫다
    if (item === null || !input.once) await unplaceStored(userId, storeName, bodyId);
    throw e;
  }
  // 사진은 미리 썸네일을 만들어 둔다 — 다른 기기에서 열었을 때 바로 뜨게 (응답은 기다리지 않는다)
  if (file.kind === "image") void thumbnail(userId, storeName, "sm");
  return { item: toFileItem(file), duplicate: false };
}

/** 요청 본문 하나를 파일로 받는다 (디스크로 스트리밍). */
export async function ingestStream(
  userId: number,
  body: ReadableStream<Uint8Array>,
  meta: { name: string; mime: string; device: string; folderId: number | null; declaredSize?: number; always?: boolean; /** 이 storeName 으로 이미 등록돼 있으면 그것을 돌려준다 */ once?: string },
): Promise<Ingested> {
  const remaining = await checkRoom(userId, meta.declaredSize ?? 0);

  const bodyId = randomUUID();
  let saved: { size: number; hash: string };
  try {
    saved = await saveStream(body, userId, bodyId, remaining);
  } catch (e) {
    if (e instanceof TooLargeError) throw new ApiError(413, "quota_exceeded");
    if (isDiskFull(e)) throw diskFull();
    // 업로드 도중 연결이 끊긴 경우 등 — 반쯤 쓴 파일은 saveStream 이 지웠다
    throw new ApiError(400, "upload_failed");
  }
  return inTurn(userId, async () => {
    const { once, name, mime, device, folderId, always } = meta;
    const storeName = once ?? bodyId;
    try {
      const known = once ? await registered(userId, once, bodyId) : null;
      if (known) return { item: known, duplicate: true };
      return await registerStored({ userId, bodyId, storeName, ...saved, name, mime, device, folderId, always, once: true });
    } finally {
      // 이어 올릴 수 없는 길이라 남겨 둘 까닭이 없다 (등록됐으면 벌써 제자리로 옮겨져 있다)
      await removePartial(userId, bodyId);
    }
  });
}

/** 메모의 이름 = 첫 줄 (다운로드·공유 때 파일명으로 쓰임) */
export function noteName(text: string): string {
  return cut(text.split("\n")[0].replace(/[\\/\u0000-\u001f]/g, " ").trim(), 60) || "메모";
}

/**
 * 보낸 글 저장. 메모로는 긴 글(로그·문서를 붙여 넣은 것)은 .txt 파일로 — 말없이 잘리지 않게.
 * 메모와 똑같이 다룬다: 같은 key 로 다시 오면 (그사이 옮기거나 지웠어도) 처음 것을, 같은 글을 새로 보내면 새 항목을.
 */
export async function saveText(userId: number, raw: string, device: string, key?: string): Promise<FileItem> {
  const text = raw.normalize("NFC"); // 맥에서 복사한 이름은 자모가 풀려 있다 — 검색되게 합친다
  if (text.length <= NOTE_MAX) return createNote(userId, text, device, key);
  const bytes = new TextEncoder().encode(text);
  const { item } = await ingestStream(userId, new Blob([bytes]).stream(), {
    name: `${noteName(text)}.txt`,
    mime: "text/plain",
    device,
    folderId: null,
    declaredSize: bytes.length,
    always: true,
    once: key ? keyedUUID(`${userId}:${key}`) : undefined,
  });
  return item;
}

/** 같은 값이면 늘 같은 UUID (storeName 은 UUID 모양만 받는다 — lib/storage.ts) */
function keyedUUID(value: string): string {
  const hex = createHash("sha256").update(value).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
}

/**
 * 글·링크 메모 만들기. 본문은 DB 에만 저장 (디스크 파일 없음).
 * key: 보낸 쪽이 붙인 표. 저장은 됐는데 응답이 끊기면 보낸 쪽은 다시 보낸다 — 같은 key 면 처음 것을 돌려준다.
 * 메모는 storeName 을 쓰지 않으므로 그 고유 제약을 빌려 DB 가 중복을 막게 한다.
 */
export async function createNote(userId: number, text: string, device: string, key?: string): Promise<FileItem> {
  const storeName = key ? keyedUUID(`${userId}:${key}`) : randomUUID();
  const existing = () => prisma.file.findUnique({ where: { storeName }, select: FILE_SELECT });
  if (key) {
    const known = await existing();
    if (known) return toFileItem(known);
  }
  const size = Buffer.byteLength(text, "utf8");
  // 글은 DB 에 들어가니 파일 디스크가 꽉 차도 받는다
  const usage = await getUsage(userId);
  if (size > usage.quota - usage.used - usage.trash) throw new ApiError(413, "quota_exceeded");
  const create = prisma.file.create({
    data: {
      userId,
      name: noteName(text),
      storeName,
      size: BigInt(size),
      mime: "text/plain",
      kind: "note",
      text,
      device,
    },
    select: FILE_SELECT,
  });
  try {
    return toFileItem(await create);
  } catch (e) {
    // 두 탭이 동시에 보냈다 — 먼저 들어간 것을
    const winner = key ? await existing() : null;
    if (winner) return toFileItem(winner);
    throw e;
  }
}
