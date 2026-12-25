// 파일·폴더 조회와 직렬화 (서버 전용). BigInt·Date 를 클라이언트로 넘길 수 있는 값으로 바꾼다.
import { createHash } from "node:crypto";
import { ApiError } from "@/lib/api";
import { BODY_LENGTH } from "@/lib/body-length";
import { prisma } from "@/lib/db";
import { byName, type FolderItem } from "@/lib/folders";
import { contentDisposition } from "@/lib/names";
import { inlineType } from "@/lib/file-kind";
import { parseRange } from "@/lib/range";
import { freeBytes, readStored, storedSize } from "@/lib/storage";
import { textEncoding } from "@/lib/text-encoding";

export type FileItem = {
  id: number;
  name: string;
  size: number;
  kind: string;
  /** 메모(텍스트·링크) 본문. 파일이면 null */
  text: string | null;
  device: string;
  shareToken: string | null;
  /** 공유 만료 시각 (없으면 끌 때까지) */
  shareExpiresAt: string | null;
  shareHasPassword: boolean;
  folderId: number | null;
  starred: boolean;
  /** 사진·영상의 가로·세로 (모르면 null). 영상은 값이 있으면 첫 장면 그림도 있다 */
  width: number | null;
  height: number | null;
  /** 영상 길이(초) */
  duration: number | null;
  createdAt: string;
  deletedAt: string | null;
};

/** capacity: 정해 둔 한도(quota)와 디스크에 실제로 남은 자리 중 먼저 차는 쪽 */
export type Usage = { capacity: number; quota: number; used: number; trash: number };

export const FILE_SELECT = {
  id: true,
  name: true,
  size: true,
  kind: true,
  text: true,
  device: true,
  shareToken: true,
  shareExpiresAt: true,
  sharePassword: true,
  folderId: true,
  starred: true,
  width: true,
  height: true,
  duration: true,
  createdAt: true,
  deletedAt: true,
} as const;

type FileRow = Omit<FileItem, "size" | "createdAt" | "deletedAt" | "shareExpiresAt" | "shareHasPassword"> & {
  size: bigint;
  createdAt: Date;
  deletedAt: Date | null;
  shareExpiresAt: Date | null;
  sharePassword: string | null;
};

export function toFileItem(f: FileRow): FileItem {
  return {
    id: f.id,
    name: f.name,
    size: Number(f.size),
    kind: f.kind,
    text: f.text,
    device: f.device,
    // 기한이 지난 링크는 공유하지 않는 것과 같다
    ...(f.shareExpiresAt && f.shareExpiresAt <= new Date()
      ? { shareToken: null, shareExpiresAt: null, shareHasPassword: false }
      : // 해시는 클라이언트로 보내지 않는다 — 걸려 있는지만
        { shareToken: f.shareToken, shareExpiresAt: f.shareExpiresAt?.toISOString() ?? null, shareHasPassword: f.sharePassword !== null }),
    folderId: f.folderId,
    starred: f.starred,
    width: f.width,
    height: f.height,
    duration: f.duration,
    createdAt: f.createdAt.toISOString(),
    deletedAt: f.deletedAt?.toISOString() ?? null,
  };
}

/** 저장 한도와 사용량 (보관함 + 휴지통). 휴지통도 디스크를 차지하므로 한도에 포함한다. */
export async function getUsage(userId: number): Promise<Usage> {
  const [user, active, trashed, free] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { capacity: true } }),
    prisma.file.aggregate({ where: { userId, deletedAt: null }, _sum: { size: true } }),
    prisma.file.aggregate({ where: { userId, deletedAt: { not: null } }, _sum: { size: true } }),
    freeBytes(),
  ]);
  const quota = Number(user.capacity);
  const used = Number(active._sum.size ?? 0);
  const trash = Number(trashed._sum.size ?? 0);
  return { capacity: Math.min(quota, used + trash + free), quota, used, trash };
}

/** 목록을 읽기 시작한 시각 — 이보다 먼저 저장된 것은 그 목록에 이미 반영돼 있다 */
export const readStart = () => Date.now();

/** 목록이 바뀌었는지 알아보는 값 — 다른 기기에서 보낸 게 바로 뜨도록 클라이언트가 주기적으로 비교한다. */
export async function listStamp(userId: number): Promise<string> {
  const [files, folders] = await Promise.all([
    prisma.file.aggregate({ where: { userId }, _count: true, _max: { updatedAt: true } }),
    prisma.folder.aggregate({ where: { userId }, _count: true, _max: { updatedAt: true } }),
  ]);
  return [files._count, files._max.updatedAt?.getTime() ?? 0, folders._count, folders._max.updatedAt?.getTime() ?? 0].join(":");
}

export async function listFolders(userId: number): Promise<FolderItem[]> {
  const folders = await prisma.folder.findMany({ where: { userId }, select: { id: true, name: true, parentId: true }, orderBy: { id: "asc" } });
  return folders.sort((a, b) => byName(a.name, b.name));
}

/** 이 사용자의 폴더인지 확인하고 id 를 돌려줌. null 은 그대로(최상위). 남의 것·없는 것이면 예외. */
export async function ownedFolderId(userId: number, folderId: number | null): Promise<number | null> {
  if (folderId === null) return null;
  const folder = await prisma.folder.findFirst({ where: { id: folderId, userId }, select: { id: true } });
  if (!folder) throw new ApiError(404, "folder_not_found");
  return folder.id;
}

/** 공유 링크로 열 수 있는 파일 (토큰 일치 · 휴지통 아님 · 만료 전). 없으면 null */
export async function findShared(token: string) {
  if (!token) return null;
  return prisma.file.findFirst({
    where: { shareToken: token, deletedAt: null, OR: [{ shareExpiresAt: null }, { shareExpiresAt: { gt: new Date() } }] },
  });
}

// 휴지통에 들어간 지 이만큼 지난 항목은 자동으로 완전 삭제
export const TRASH_KEEP_DAYS = 30;

/** 휴지통 항목이 완전히 지워지기까지 남은 날 */
export function trashDaysLeft(deletedAt: Date, now = new Date()): number {
  return Math.max(0, Math.ceil((deletedAt.getTime() + TRASH_KEEP_DAYS * 86_400_000 - now.getTime()) / 86_400_000));
}

export function deviceOf(value: unknown): "mobile" | "desktop" {
  return value === "mobile" ? "mobile" : "desktop";
}

/** 다운로드/미리보기 응답. Range(이어받기·영상 탐색) 지원. inline 은 안전한 형식만. */
export async function fileResponse(
  req: Request,
  file: { userId: number; storeName: string; name: string; text: string | null },
  inline: boolean,
): Promise<Response> {
  // 메모는 디스크 파일 없이 본문을 .txt 로 내려준다
  if (file.text !== null) {
    const name = file.name.endsWith(".txt") ? file.name : `${file.name}.txt`;
    return new Response(file.text, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", name),
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const size = await storedSize(file.userId, file.storeName);
  if (size === null) return Response.json({ error: "file_missing" }, { status: 410 });

  let safeType = inline ? inlineType(file.name) : null;
  if (safeType?.startsWith("text/") && size > 0) {
    const head = await new Response(readStored(file.userId, file.storeName, { start: 0, end: Math.min(size, 65_536) - 1 })).bytes();
    safeType = `text/plain; charset=${textEncoding(head)}`;
  }
  // 본문은 올린 뒤 바뀌지 않는다 (storeName 마다 고정). 이름은 바뀔 수 있어 같이 넣는다 — 형식이 이름을 따르므로
  const etag = `"${file.storeName}-${createHash("sha1").update(file.name).digest("hex").slice(0, 8)}"`;
  const headers = new Headers({
    ETag: etag,
    "Content-Type": safeType ?? "application/octet-stream",
    "Content-Disposition": contentDisposition(safeType ? "inline" : "attachment", file.name),
    "Accept-Ranges": "bytes",
    // 미리보기는 하루 동안 다시 받지 않는다 — 앞뒤로 넘길 때마다 원본을 새로 받던 것
    "Cache-Control": safeType ? "private, max-age=86400" : "private, no-cache",
    "X-Content-Type-Options": "nosniff",
  });

  if (!req.headers.get("range") && req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }

  const range = parseRange(req.headers.get("range"), size);
  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    headers.set(BODY_LENGTH, String(range.end - range.start + 1));
    return new Response(readStored(file.userId, file.storeName, range), { status: 206, headers });
  }
  headers.set(BODY_LENGTH, String(size));
  if (size === 0) return new Response(null, { status: 200, headers });
  return new Response(readStored(file.userId, file.storeName), { status: 200, headers });
}
