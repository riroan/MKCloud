import { NextResponse } from "next/server";
import { idParam, notFound, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";

// DELETE /api/tokens/:id — 토큰 폐기 (그 토큰을 쓰던 단축어는 더 이상 올리지 못한다)
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const { count } = await prisma.apiToken.deleteMany({ where: { id, userId } });
  if (count === 0) throw notFound();
  return NextResponse.json({ ok: true });
}, { sessionOnly: true });
