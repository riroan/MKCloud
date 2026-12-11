import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { SCOPES } from "@/lib/scopes";
import { hashToken, newToken } from "@/lib/token-auth";

const schema = z.object({ name: z.string().trim().min(1).max(100), scope: z.enum(SCOPES).default("upload") });

// POST /api/tokens — API 토큰 만들기. 원문은 이 응답에서 한 번만 나간다.
// 토큰으로는 못 부른다 (읽기 토큰이 전체 권한 토큰을 만들지 못하게) — 로그인한 화면에서만.
export const POST = withUser(async (req, userId) => {
  const { name, scope } = await parseBody(req, schema);
  if ((await prisma.apiToken.count({ where: { userId } })) >= 20) throw new ApiError(400, "too_many_tokens");
  const token = newToken();
  const row = await prisma.apiToken.create({ data: { userId, name, scope, tokenHash: hashToken(token) }, select: { id: true } });
  return NextResponse.json({ id: row.id, token }, { status: 201 });
}, { sessionOnly: true });
