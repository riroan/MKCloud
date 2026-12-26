import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/items/day?d=2026-03-02 — 채팅에서 그 날짜로 옮겨 갈 항목. 그날 것이 없으면 그 뒤 처음 것, 그것도 없으면 마지막 것.
export const GET = withUser(async (req, userId) => {
  const d = new URL(req.url).searchParams.get("d") ?? "";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00+09:00`) : new Date(NaN);
  if (Number.isNaN(+from)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const where = { userId, deletedAt: null };
  const select = { id: true, createdAt: true };
  const item =
    (await prisma.file.findFirst({ where: { ...where, createdAt: { gte: from } }, select, orderBy: { id: "asc" } })) ??
    (await prisma.file.findFirst({ where, select, orderBy: { id: "desc" } }));
  return NextResponse.json({ item }, { headers: { "Cache-Control": "no-store" } });
});
