// 완전 삭제 (DB 행 + 디스크 본문 + 썸네일). 서버 전용.
import { prisma } from "@/lib/db";
import { TRASH_KEEP_DAYS } from "@/lib/files";
import { removeStored } from "@/lib/storage";
import { removeThumbnail } from "@/lib/thumb";

type Target = { id: number; storeName: string; text: string | null };

export async function purgeFiles(userId: number, files: Target[]): Promise<number> {
  if (files.length === 0) return 0;
  await prisma.file.deleteMany({ where: { userId, id: { in: files.map((f) => f.id) } } });
  for (const f of files) {
    if (f.text !== null) continue; // 메모는 디스크 파일이 없다
    await removeStored(userId, f.storeName);
    await removeThumbnail(userId, f.storeName);
  }
  return files.length;
}

const select = { id: true, storeName: true, text: true } as const;

/** 휴지통 전체 비우기 */
export async function emptyTrash(userId: number): Promise<number> {
  return purgeFiles(userId, await prisma.file.findMany({ where: { userId, deletedAt: { not: null } }, select }));
}

/** 휴지통에서 보관 기간(30일)이 지난 항목 정리. 휴지통을 열 때 실행된다. */
export async function purgeExpiredTrash(userId: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - TRASH_KEEP_DAYS * 86_400_000);
  return purgeFiles(userId, await prisma.file.findMany({ where: { userId, deletedAt: { lt: cutoff } }, select }));
}
