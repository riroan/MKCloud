// 완전 삭제 (DB 행 + 디스크 본문 + 썸네일). 서버 전용.
import { prisma } from "@/lib/db";
import { TRASH_KEEP_DAYS } from "@/lib/files";
import { removeStored } from "@/lib/storage";
import { removeThumbnail } from "@/lib/thumb";

const PARALLEL = 16;

type Target = { id: number; storeName: string; text: string | null };

/**
 * 휴지통에 있는 것만 지운다. 고르고 나서 지우기까지 사이에 다른 기기에서 복원한 것은 남긴다 — 되돌릴 수 없으니까.
 * 지운 개수를 돌려준다.
 */
export async function purgeFiles(userId: number, files: Target[]): Promise<number> {
  if (files.length === 0) return 0;
  const ids = files.map((f) => f.id);
  await prisma.file.deleteMany({ where: { userId, id: { in: ids }, deletedAt: { not: null } } });
  const kept = new Set((await prisma.file.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((f) => f.id));
  const gone = files.filter((f) => f.text === null && !kept.has(f.id)); // 메모는 디스크 파일이 없다
  // 하나를 못 지워도 나머지는 지운다 — 목록에서는 이미 사라져 다시 지울 기회가 없다
  const remove = (f: Target) =>
    Promise.all([removeStored(userId, f.storeName), removeThumbnail(userId, f.storeName)]).catch((e) => console.error("파일을 지우지 못함", f.storeName, e));
  for (let i = 0; i < gone.length; i += PARALLEL) await Promise.all(gone.slice(i, i + PARALLEL).map(remove));
  return files.length - kept.size;
}

const select = { id: true, storeName: true, text: true } as const;

/** 휴지통 전체 비우기 */
export async function emptyTrash(userId: number): Promise<number> {
  return purgeFiles(userId, await prisma.file.findMany({ where: { userId, deletedAt: { not: null } }, select }));
}

/** 휴지통에서 보관 기간(30일)이 지난 항목 정리. 휴지통을 열 때와 새 파일을 받을 때(가끔) 실행된다. */
export async function purgeExpiredTrash(userId: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - TRASH_KEEP_DAYS * 86_400_000);
  return purgeFiles(userId, await prisma.file.findMany({ where: { userId, deletedAt: { lt: cutoff } }, select }));
}
