import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { hashToken, newToken } from "@/lib/token-auth";

const schema = z.object({ name: z.string().trim().min(1).max(100) });

// POST /api/tokens — 업로드 전용 토큰 만들기. 원문은 이 응답에서 한 번만 나간다.
export const POST = withUser(async (req, userId) => {
  const { name } = await parseBody(req, schema);
  if ((await prisma.apiToken.count({ where: { userId } })) >= 20) throw new ApiError(400, "too_many_tokens");
  const token = newToken();
  const row = await prisma.apiToken.create({ data: { userId, name, tokenHash: hashToken(token) }, select: { id: true } });
  return NextResponse.json({ id: row.id, token }, { status: 201 });
});
