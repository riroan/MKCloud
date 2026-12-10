import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { removeStored } from "@/lib/storage";
import { removeThumbnail } from "@/lib/thumb";

// DELETE /api/trash — 휴지통 비우기
export const DELETE = withUser(async (_req, userId) => {
  const files = await prisma.file.findMany({
    where: { userId, deletedAt: { not: null } },
    select: { id: true, storeName: true, text: true },
  });
  await prisma.file.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
  for (const f of files) {
    if (f.text !== null) continue;
    await removeStored(userId, f.storeName);
    await removeThumbnail(userId, f.storeName);
  }
  return NextResponse.json({ ok: true, removed: files.length });
});
