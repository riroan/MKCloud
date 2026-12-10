import { readFile } from "node:fs/promises";
import { idParam, notFound, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { isHeic } from "@/lib/file-kind";
import { thumbnail } from "@/lib/thumb";

export const dynamic = "force-dynamic";

// GET /api/files/:id/thumb          — 사진 썸네일 (webp). 처음 요청 때 만들어 디스크에 캐시.
// GET /api/files/:id/thumb?size=lg  — 크게 보기용 (브라우저가 직접 못 여는 HEIC 를 볼 때)
export const GET = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({
    where: { id, userId, kind: "image" },
    select: { userId: true, storeName: true, name: true },
  });
  if (!file) throw notFound();
  const size = new URL(req.url).searchParams.get("size") === "lg" ? "lg" : "sm";
  const thumbPath = await thumbnail(file.userId, file.storeName, size, isHeic(file.name));
  if (!thumbPath) throw notFound(); // 지원 안 하는 형식(SVG 등) → 화면은 아이콘으로 대체
  return new Response(new Uint8Array(await readFile(/*turbopackIgnore: true*/ thumbPath)), {
    headers: {
      "Content-Type": "image/webp",
      // 파일 내용은 바뀌지 않으므로(id 별 고정) 오래 캐시
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});
