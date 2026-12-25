import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";

const ids = z.array(z.number().int()).max(100_000);
const schema = z.object({
  /** 위 폴더가 먼저 오는 순서로 */
  folders: z.array(z.object({ id: z.number().int(), name: z.string().min(1).max(255), parentId: z.number().int().nullable() })).min(1).max(5000),
  files: z.array(z.object({ folderId: z.number().int(), trashed: ids, already: ids })).max(5000),
});

const CHUNK = 1000;

// POST /api/folders/restore — 방금 지운 폴더 되돌리기. 본문은 DELETE /api/folders/:id 가 돌려준 undo 그대로.
// 예전 번호로 다시 만들어 열어 둔 주소도 이어진다. 그새 옮기거나 완전히 지운 것은 건드리지 않는다.
export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, schema);
  const wanted = new Set(input.folders.map((f) => f.id));
  const root = input.folders[0].parentId;
  const parent = root === null ? null : await prisma.folder.findFirst({ where: { id: root, userId }, select: { id: true } });
  await prisma.$transaction(async (tx) => {
    // 두 번 누른 것이면 이미 있다
    const there = new Set((await tx.folder.findMany({ where: { id: { in: [...wanted] } }, select: { id: true } })).map((f) => f.id));
    for (const f of input.folders) {
      if (there.has(f.id)) continue;
      await tx.folder.create({ data: { id: f.id, userId, name: f.name, parentId: f.parentId !== null && wanted.has(f.parentId) ? f.parentId : (parent?.id ?? null) } });
    }
    const mine = new Set((await tx.folder.findMany({ where: { userId, id: { in: [...wanted] } }, select: { id: true } })).map((f) => f.id));
    for (const { folderId, trashed, already } of input.files) {
      if (!mine.has(folderId)) continue;
      for (const [list, data] of [
        [trashed, { folderId, deletedAt: null }],
        [already, { folderId }],
      ] as const) {
        for (let i = 0; i < list.length; i += CHUNK) {
          await tx.file.updateMany({ where: { userId, folderId: null, id: { in: list.slice(i, i + CHUNK) } }, data });
        }
      }
    }
  }, { timeout: 30_000 });
  return NextResponse.json({ ok: true });
});
