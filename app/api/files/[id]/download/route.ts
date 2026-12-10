import { idParam, notFound, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fileResponse } from "@/lib/files";

export const dynamic = "force-dynamic";

// GET /api/files/:id/download        → 첨부로 내려받기
// GET /api/files/:id/download?inline=1 → 브라우저에서 바로 열기 (안전한 형식만, 아니면 내려받기)
export const GET = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();
  return fileResponse(req, file, new URL(req.url).searchParams.get("inline") === "1");
});
