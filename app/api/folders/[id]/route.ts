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
// (휴지통에서 복원하면 폴더 없이 최상위로 돌아온다). 응답의 undo 를 POST /api/folders/restore 로 보내면 폴더째 되돌아온다.
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const folder = await prisma.folder.findFirst({ where: { id, userId }, select: { id: true } });
  if (!folder) throw notFound();
  const all = await listFolders(userId);
  const ids = descendantIds(all, id);
  const inside = { userId, folderId: { in: ids } };
  const now = new Date();
  const { held, unshared } = await prisma.$transaction(
    async (tx) => {
      const unshared = await tx.file.count({ where: { ...inside, deletedAt: null, shareToken: { not: null } } });
      await tx.file.updateMany({ where: { ...inside, deletedAt: null }, data: { deletedAt: now, shareToken: null, shareExpiresAt: null, sharePassword: null } });
      // 옮긴 다음에 센다 — 지우는 사이에 올라온 파일도 되돌릴 때 빠지지 않게
      const held = await tx.file.findMany({ where: { ...inside, deletedAt: { not: null } }, select: { id: true, folderId: true, deletedAt: true } });
      // FK cascade 에 맡기면 열다섯 단계보다 깊은 폴더를 못 지운다 (InnoDB 의 한계) — 서로 떼어 놓고 한꺼번에.
      // 파일의 folderId 는 SET NULL
      await tx.folder.updateMany({ where: { userId, id: { in: ids } }, data: { parentId: null } });
      await tx.folder.deleteMany({ where: { userId, id: { in: ids } } });
      return { held, unshared };
    },
    // 앞서 읽은 뒤에 커밋된 것도 보이게
    { isolationLevel: "ReadCommitted", timeout: 30_000 },
  );
  const byId = new Map(all.map((f) => [f.id, f]));
  const files = new Map<number, { folderId: number; trashed: number[]; already: number[] }>();
  let trashed = 0;
  for (const f of held) {
    const justNow = +f.deletedAt! === +now;
    if (justNow) trashed++;
    const at = files.get(f.folderId!) ?? { folderId: f.folderId!, trashed: [], already: [] };
    (justNow ? at.trashed : at.already).push(f.id); // 원래 휴지통에 있던 것은 자리만 되돌린다
    files.set(f.folderId!, at);
  }
  const undo = { folders: ids.map((i) => byId.get(i)!), files: [...files.values()] };
  return NextResponse.json({ ok: true, trashed, unshared, undo });
});
