// 사진 썸네일 — 처음 볼 때 sharp 로 만들어 STORAGE_DIR/<userId>/thumbs/<storeName>.webp 에 캐시.
import { access, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { storagePath } from "@/lib/storage";

const SIZE = 640; // 말풍선 최대 폭(320px)의 2배 — 레티나 대응

function thumbPath(userId: number, storeName: string): string {
  const original = storagePath(userId, storeName);
  return path.join(path.dirname(original), "thumbs", `${storeName}.webp`);
}

/** 썸네일 경로. 만들 수 없는 형식이면 null. */
export async function thumbnail(userId: number, storeName: string): Promise<string | null> {
  const target = thumbPath(userId, storeName);
  try {
    await access(/*turbopackIgnore: true*/ target);
    return target;
  } catch {
    // 아직 없음 → 생성
  }
  try {
    await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
    await sharp(storagePath(userId, storeName))
      .rotate() // EXIF 방향 반영 (폰 사진)
      .resize(SIZE, SIZE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 74 })
      .toFile(target);
    return target;
  } catch {
    await rm(/*turbopackIgnore: true*/ target, { force: true });
    return null;
  }
}

export async function removeThumbnail(userId: number, storeName: string): Promise<void> {
  await rm(/*turbopackIgnore: true*/ thumbPath(userId, storeName), { force: true });
}
