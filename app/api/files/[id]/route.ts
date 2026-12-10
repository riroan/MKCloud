import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, idParam, notFound, parseBody, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fileKind } from "@/lib/file-kind";
import { FILE_SELECT, toFileItem } from "@/lib/files";
import { cleanName } from "@/lib/names";
import { removeStored } from "@/lib/storage";
import { removeThumbnail } from "@/lib/thumb";

const patchSchema = z.object({
  name: z.string().max(255).optional(),
  // true = 휴지통으로, false = 복원
  deleted: z.boolean().optional(),
  // true = 공유 링크 만들기, false = 끄기
  shared: z.boolean().optional(),
});

// PATCH /api/files/:id — 이름 변경 · 휴지통/복원 · 공유 링크 켜기/끄기
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const input = await parseBody(req, patchSchema);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();

  const data: { name?: string; kind?: string; deletedAt?: Date | null; shareToken?: string | null } = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    if (!name) throw new ApiError(400, "invalid_name");
    data.name = name;
    if (file.text === null) data.kind = fileKind(name);
  }
  if (input.deleted !== undefined) {
    data.deletedAt = input.deleted ? new Date() : null;
    // 휴지통에 넣으면 공유 링크도 끊는다 — 지운 줄 알았던 파일이 계속 공개돼 있지 않게
    if (input.deleted) data.shareToken = null;
  }
  if (input.shared !== undefined) {
    if (input.shared && (file.deletedAt || data.deletedAt)) throw new ApiError(400, "in_trash");
    data.shareToken = input.shared ? (file.shareToken ?? randomBytes(24).toString("base64url")) : null;
  }

  const updated = await prisma.file.update({ where: { id }, data, select: FILE_SELECT });
  return NextResponse.json({ item: toFileItem(updated) });
});

// DELETE /api/files/:id — 완전 삭제 (디스크에서도 지움)
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();
  await prisma.file.delete({ where: { id } });
  if (file.text === null) {
    await removeStored(userId, file.storeName);
    await removeThumbnail(userId, file.storeName);
  }
  return NextResponse.json({ ok: true });
});
