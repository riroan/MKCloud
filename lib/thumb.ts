// 사진 썸네일 — 처음 볼 때 sharp 로 만들어 STORAGE_DIR/<userId>/thumbs/ 에 캐시.
// 아이폰 원본(HEIC)은 sharp 가 읽지 못해 먼저 JPEG 로 풀어서 넘긴다.
import { access, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { storagePath } from "@/lib/storage";

export type ThumbSize = "sm" | "lg";

// sm: 목록·말풍선 (말풍선 최대 폭 320px 의 2배 — 레티나 대응) · lg: 크게 보기 (브라우저가 못 여는 HEIC 용)
const PIXELS: Record<ThumbSize, number> = { sm: 640, lg: 2400 };
// HEIC 를 푸는 동안 원본을 메모리에 올리므로 상한을 둔다
const HEIC_MAX_BYTES = 80 * 1024 * 1024;

function thumbPath(userId: number, storeName: string, size: ThumbSize): string {
  const original = storagePath(userId, storeName);
  return path.join(path.dirname(original), "thumbs", `${storeName}${size === "lg" ? ".lg" : ""}.webp`);
}

async function heicToJpeg(file: string): Promise<Buffer> {
  const input = await readFile(/*turbopackIgnore: true*/ file);
  if (input.length > HEIC_MAX_BYTES) throw new Error("heic too large");
  const { default: convert } = await import("heic-convert");
  return Buffer.from(await convert({ buffer: input, format: "JPEG", quality: 0.9 }));
}

/** 썸네일 경로. 만들 수 없는 형식이면 null. */
export async function thumbnail(userId: number, storeName: string, size: ThumbSize, heic: boolean): Promise<string | null> {
  const target = thumbPath(userId, storeName, size);
  try {
    await access(/*turbopackIgnore: true*/ target);
    return target;
  } catch {
    // 아직 없음 → 생성
  }
  try {
    await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
    const original = storagePath(userId, storeName);
    await sharp(heic ? await heicToJpeg(original) : original)
      .rotate() // EXIF 방향 반영 (폰 사진)
      .resize(PIXELS[size], PIXELS[size], { fit: "inside", withoutEnlargement: true })
      .webp({ quality: size === "lg" ? 84 : 74 })
      .toFile(target);
    return target;
  } catch {
    await rm(/*turbopackIgnore: true*/ target, { force: true });
    return null;
  }
}

export async function removeThumbnail(userId: number, storeName: string): Promise<void> {
  await rm(/*turbopackIgnore: true*/ thumbPath(userId, storeName, "sm"), { force: true });
  await rm(/*turbopackIgnore: true*/ thumbPath(userId, storeName, "lg"), { force: true });
}
