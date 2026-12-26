// 사진 썸네일 — 올릴 때(또는 처음 볼 때) sharp 로 만들어 STORAGE_DIR/<userId>/thumbs/ 에 캐시.
// 아이폰 원본(HEIC)은 sharp 가 읽지 못해 먼저 풀어서 넘긴다 (lib/heic.ts).
import { randomUUID } from "node:crypto";
import { access, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { decodeHeic } from "@/lib/heic";
import { storagePath } from "@/lib/storage";

// 긴 변 픽셀. 화면에 놓이는 크기의 3배(아이폰 레티나)까지만 — 크면 받는 시간만 늘어난다.
// xs: 목록 줄(40px) · md: 바둑판·앨범 칸 · sm: 말풍선(224px) · phone: 폰에서 크게 보기(화면 가로 1206px 에 4:3 사진이 꽉 차는 크기) · lg: 크게 보기
const PIXELS = { xs: 160, md: 420, sm: 700, phone: 1620, lg: 2400 } as const;
export type ThumbSize = keyof typeof PIXELS;
export const isThumbSize = (v: string | null): v is ThumbSize => v !== null && v in PIXELS;

// sm 은 예전부터 접미사 없이 저장해 왔다
const suffix = (size: ThumbSize) => (size === "sm" ? "" : `.${size}`);

// HEIC 를 푸는 동안 원본을 메모리에 올리므로 상한을 둔다
const HEIC_MAX_BYTES = 80 * 1024 * 1024;

function thumbPath(userId: number, storeName: string, size: ThumbSize): string {
  const original = storagePath(userId, storeName);
  return path.join(path.dirname(original), "thumbs", `${storeName}${suffix(size)}.webp`);
}

const exists = (file: string) =>
  access(/*turbopackIgnore: true*/ file).then(
    () => true,
    () => false,
  );

type Image = ReturnType<typeof sharp>;

/** 아이폰 원본인지 이름이 아니라 내용으로 안다 — 속은 JPEG 인데 이름만 .HEIC 로 내보내는 앱도, 그 반대도 있다 */
async function isHeicFile(file: string): Promise<boolean> {
  const handle = await open(/*turbopackIgnore: true*/ file).catch(() => null);
  if (!handle) return false;
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(64), 0, 64, 0);
    const head = buffer.toString("latin1", 0, bytesRead);
    return head.slice(4, 8) === "ftyp" && /^(hei|hev|mif1|msf1)/.test(head.slice(8, 12)) && !head.includes("avif");
  } finally {
    await handle.close();
  }
}

async function openImage(file: string, heic: boolean) {
  if (!heic) return sharp(file);
  const input = await readFile(/*turbopackIgnore: true*/ file);
  if (input.length > HEIC_MAX_BYTES) throw new Error("heic too large");
  const { width, height, data } = await decodeHeic(new Uint8Array(input));
  return sharp(data, { raw: { width, height, channels: 4 } }).removeAlpha();
}

// 큰 사진을 한꺼번에 여러 장 풀면 메모리가 치솟는다 — 동시에 2장까지만, 나머지는 줄 세운다
const MAX_PARALLEL = 2;
let running = 0;
const queue: (() => void)[] = [];
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => queue.push(resolve));
  running++;
  try {
    return await job();
  } finally {
    running--;
    queue.shift()?.();
  }
}

// 같은 썸네일을 동시에 여러 번 만들지 않게 — 만드는 중이면 그걸 같이 기다린다
const inflight = new Map<string, Promise<string | null>>();

/** 썸네일 경로. 만들 수 없는 형식이면 null. */
export async function thumbnail(userId: number, storeName: string, size: ThumbSize): Promise<string | null> {
  const target = thumbPath(userId, storeName, size);
  const pending = inflight.get(target);
  if (pending) return pending;
  if (await exists(target)) return target;
  const job = inflight.get(target) ?? create(userId, storeName, size, target).finally(() => inflight.delete(target));
  inflight.set(target, job);
  return job;
}

/** 화면이 그려 보낸 영상의 첫 장면을 썸네일(sm)로 저장한다. 그림이 아니면 false. */
export async function savePoster(userId: number, storeName: string, image: Uint8Array): Promise<boolean> {
  return (await write(() => sharp(image), "sm", thumbPath(userId, storeName, "sm"))) !== null;
}

async function create(userId: number, storeName: string, size: ThumbSize, target: string): Promise<string | null> {
  // 작은 것은 원본이 아니라 sm 에서 줄인다 — 1200만 화소를 다시 푸는 것보다 훨씬 빠르다
  let source = storagePath(userId, storeName);
  let decode = false;
  if (size === "xs" || size === "md") {
    const sm = await thumbnail(userId, storeName, "sm");
    if (!sm) return null;
    source = sm;
  } else if (await isHeicFile(source)) {
    // HEIC 는 푸는 데 몇 초 걸린다 — 올릴 때(sm) 한 번만 풀어 lg 를 만들고 나머지는 거기서 줄인다. 크게 볼 때 기다리지 않게
    if (size === "lg") decode = true;
    else {
      const lg = await thumbnail(userId, storeName, "lg");
      if (!lg) return null;
      source = lg;
    }
  }
  return write(() => openImage(source, decode), size, target);
}

async function write(load: () => Image | Promise<Image>, size: ThumbSize, target: string): Promise<string | null> {
  // 다 쓴 다음 이름을 바꿔 넣는다 — 반쯤 쓴 파일을 다른 요청이 읽어 오래 캐시하지 않게
  const tmp = `${target}.${randomUUID()}.tmp`;
  try {
    await mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
    await limited(async () =>
      (await load())
        .rotate() // EXIF 방향 반영 (폰 사진)
        .resize(PIXELS[size], PIXELS[size], { fit: "inside", withoutEnlargement: true })
        // 크게 보기는 누른 사람이 기다리는 동안 만든다 — effort 0 이 화질은 같고 크기는 3~6% 크지만 두세 배 빠르다
        .webp(size === "lg" || size === "phone" ? { quality: 84, effort: 0 } : { quality: 74 })
        .toFile(tmp),
    );
    await rename(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ target);
    return target;
  } catch {
    await rm(/*turbopackIgnore: true*/ tmp, { force: true });
    return null;
  }
}

/** 사진 파일의 가로·세로 (EXIF 방향 반영). 머리 부분만 읽어 빠르다. 못 읽는 형식이면 null. */
export async function imageSize(file: string): Promise<{ width: number; height: number } | null> {
  try {
    const { autoOrient } = await sharp(file).metadata();
    return autoOrient.width && autoOrient.height ? { width: autoOrient.width, height: autoOrient.height } : null;
  } catch {
    return null;
  }
}

export async function removeThumbnail(userId: number, storeName: string): Promise<void> {
  await Promise.all((Object.keys(PIXELS) as ThumbSize[]).map((size) => rm(/*turbopackIgnore: true*/ thumbPath(userId, storeName, size), { force: true })));
}
