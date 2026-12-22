import { readFile } from "node:fs/promises";
import { z } from "zod";
import { ApiError, idParam, notFound, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { isHeic } from "@/lib/file-kind";
import { storagePath } from "@/lib/storage";
import { imageSize, isThumbSize, savePoster, thumbnail } from "@/lib/thumb";

export const dynamic = "force-dynamic";

// GET /api/files/:id/thumb          — 사진 썸네일 (webp). 처음 요청 때 만들어 디스크에 캐시.
// GET /api/files/:id/thumb?size=xs|md|lg — 목록 줄 · 바둑판 칸 · 크게 보기 (크기는 lib/thumb.ts)
export const GET = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({
    where: { id, userId, kind: { in: ["image", "video"] } },
    select: { userId: true, storeName: true, name: true, kind: true, width: true },
  });
  // 영상은 화면이 첫 장면을 그려 보내기(PUT) 전에는 그림이 없다
  if (!file || (file.kind === "video" && file.width === null)) throw notFound();
  const wanted = new URL(req.url).searchParams.get("size");
  const size = isThumbSize(wanted) ? wanted : "sm";
  const thumbPath = await thumbnail(file.userId, file.storeName, size, isHeic(file.name));
  if (!thumbPath) throw notFound(); // 지원 안 하는 형식(SVG 등) → 화면은 아이콘으로 대체
  // 예전에 올려 크기를 모르는 사진은 이참에 적어 둔다 (목록이 바뀐 걸로 치지 않게 updatedAt 은 그대로)
  // 원본에서 잰다. HEIC 는 못 읽으니 충분히 큰 썸네일일 때만 — 작은 것으로 적으면 채팅에서 작게 그려진다
  const heic = isHeic(file.name);
  if (file.width === null && (!heic || size === "sm" || size === "lg")) {
    const dims = await imageSize(heic ? thumbPath : storagePath(file.userId, file.storeName));
    if (dims) await prisma.$executeRaw`UPDATE File SET width = ${dims.width}, height = ${dims.height}, updatedAt = updatedAt WHERE id = ${id}`;
  }
  return new Response(new Uint8Array(await readFile(/*turbopackIgnore: true*/ thumbPath)), {
    headers: {
      "Content-Type": "image/webp",
      // 파일 내용은 바뀌지 않으므로(id 별 고정) 오래 캐시
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});

const POSTER_MAX_BYTES = 1024 * 1024;
const side = z.coerce.number().int().min(1).max(20_000);
const posterSchema = z.object({ width: side, height: side, duration: z.coerce.number().int().min(0).max(1_000_000).optional() });

// PUT /api/files/:id/thumb?width=&height=&duration= — 영상의 첫 장면 (본문 = 그림).
// 서버에는 영상을 푸는 도구가 없다. 처음 본 화면이 그린 것을 받아 두면 다음부터는 영상을 열지 않고 그림만 받는다.
// 목록이 바뀐 게 아니므로 다른 화면에 알리지 않는다.
export const PUT = withUser<IdCtx>(
  async (req, userId, ctx) => {
    const id = await idParam(ctx);
    const input = posterSchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
    if (!input.success) throw new ApiError(400, "invalid");
    const file = await prisma.file.findFirst({ where: { id, userId, kind: "video" }, select: { storeName: true, width: true } });
    if (!file) throw notFound();
    if (file.width !== null) return new Response(null, { status: 204 });
    if (Number(req.headers.get("content-length") ?? Infinity) > POSTER_MAX_BYTES) throw new ApiError(413, "too_large");
    if (!(await savePoster(userId, file.storeName, new Uint8Array(await req.arrayBuffer())))) throw new ApiError(400, "invalid");
    const { width, height, duration = null } = input.data;
    await prisma.$executeRaw`UPDATE File SET width = ${width}, height = ${height}, duration = ${duration}, updatedAt = updatedAt WHERE id = ${id}`;
    return new Response(null, { status: 204 });
  },
  { notify: false },
);
