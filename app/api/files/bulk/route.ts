import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { ownedFolderId } from "@/lib/files";
import { purgeFiles } from "@/lib/purge";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("trash"), ids: z.array(z.number().int()).min(1).max(500) }),
  z.object({ action: z.literal("restore"), ids: z.array(z.number().int()).min(1).max(500) }),
  z.object({ action: z.literal("purge"), ids: z.array(z.number().int()).min(1).max(500) }),
  z.object({
    action: z.literal("move"),
    ids: z.array(z.number().int()).min(1).max(500),
    folderId: z.number().int().nullable(),
  }),
]);

// POST /api/files/bulk — 여러 항목을 한 번에 휴지통으로 · 복원 · 완전 삭제(휴지통에 있는 것만) · 폴더로 옮기기
export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, schema);
  const where = { userId, id: { in: input.ids } };
  let count = 0;
  if (input.action === "trash") {
    ({ count } = await prisma.file.updateMany({
      where: { ...where, deletedAt: null },
      data: { deletedAt: new Date(), shareToken: null, shareExpiresAt: null, sharePassword: null },
    }));
  } else if (input.action === "restore") {
    ({ count } = await prisma.file.updateMany({ where, data: { deletedAt: null } }));
  } else if (input.action === "purge") {
    const targets = await prisma.file.findMany({
      where: { ...where, deletedAt: { not: null } },
      select: { id: true, storeName: true, text: true },
    });
    count = await purgeFiles(userId, targets);
  } else {
    const folderId = await ownedFolderId(userId, input.folderId);
    ({ count } = await prisma.file.updateMany({ where, data: { folderId } }));
  }
  return NextResponse.json({ ok: true, count });
});
