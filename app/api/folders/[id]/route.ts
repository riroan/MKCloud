import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, idParam, notFound, parseBody, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { listFolders, ownedFolderId } from "@/lib/files";
import { descendantIds } from "@/lib/folders";
import { cleanName } from "@/lib/names";

const patchSchema = z.object({
  name: z.string().max(255).optional(),
  // 다른 폴더 안으로 옮기기 (null = 최상위)
  parentId: z.number().int().nullable().optional(),
});

// PATCH /api/folders/:id — 이름 바꾸기 · 옮기기
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const input = await parseBody(req, patchSchema);
  const folder = await prisma.folder.findFirst({ where: { id, userId } });
  if (!folder) throw notFound();

  const data: { name?: string; parentId?: number | null } = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    if (!name) throw new ApiError(400, "invalid_name");
    data.name = name;
  }
  if (input.parentId !== undefined) {
    const parentId = await ownedFolderId(userId, input.parentId);
    // 자기 자신이나 자기 아래 폴더로는 옮길 수 없다 (트리가 끊어짐)
    if (parentId !== null && descendantIds(await listFolders(userId), id).includes(parentId)) {
      throw new ApiError(400, "invalid_parent");
    }
    data.parentId = parentId;
  }
  const updated = await prisma.folder.update({ where: { id }, data, select: { id: true, name: true, parentId: true } });
  return NextResponse.json({ folder: updated });
});

// DELETE /api/folders/:id — 폴더 지우기. 하위 폴더까지 지워지고, 안에 있던 항목은 휴지통으로 간다
// (복원하면 폴더 없이 최상위로 돌아온다).
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const folder = await prisma.folder.findFirst({ where: { id, userId }, select: { id: true } });
  if (!folder) throw notFound();
  const ids = descendantIds(await listFolders(userId), id);
  const [trashed] = await prisma.$transaction([
    prisma.file.updateMany({
      where: { userId, folderId: { in: ids }, deletedAt: null },
      data: { deletedAt: new Date(), shareToken: null, shareExpiresAt: null, sharePassword: null },
    }),
    // 하위 폴더는 FK cascade, 파일의 folderId 는 SET NULL
    prisma.folder.delete({ where: { id } }),
  ]);
  return NextResponse.json({ ok: true, trashed: trashed.count });
});
