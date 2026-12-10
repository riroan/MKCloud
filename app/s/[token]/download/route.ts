import { prisma } from "@/lib/db";
import { fileResponse } from "@/lib/files";

export const dynamic = "force-dynamic";

// GET /s/:token/download — 공유 링크로 내려받기 (로그인 없이). 휴지통에 있으면 404.
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const file = token ? await prisma.file.findFirst({ where: { shareToken: token, deletedAt: null } }) : null;
  if (!file) return Response.json({ error: "not_found" }, { status: 404 });
  return fileResponse(req, file, false);
}
