import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, idParam, notFound, parseBody, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fileKind } from "@/lib/file-kind";
import { FILE_SELECT, ownedFolderId, toFileItem } from "@/lib/files";
import { cleanName } from "@/lib/names";
import { purgeFiles } from "@/lib/purge";

const patchSchema = z.object({
  name: z.string().max(255).optional(),
  // true = 휴지통으로, false = 복원
  deleted: z.boolean().optional(),
  // true = 공유 링크 만들기, false = 끄기
  shared: z.boolean().optional(),
  // 폴더로 옮기기 (null = 폴더 없음)
  folderId: z.number().int().nullable().optional(),
  starred: z.boolean().optional(),
});

// PATCH /api/files/:id — 이름 변경 · 휴지통/복원 · 공유 링크 켜기/끄기 · 폴더 이동 · 즐겨찾기
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const input = await parseBody(req, patchSchema);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();

  const data: {
    name?: string;
    kind?: string;
    deletedAt?: Date | null;
    shareToken?: string | null;
    folderId?: number | null;
    starred?: boolean;
  } = {};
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
  if (input.folderId !== undefined) data.folderId = await ownedFolderId(userId, input.folderId);
  if (input.starred !== undefined) data.starred = input.starred;

  const updated = await prisma.file.update({ where: { id }, data, select: FILE_SELECT });
  return NextResponse.json({ item: toFileItem(updated) });
});

// DELETE /api/files/:id — 완전 삭제 (디스크에서도 지움)
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();
  await purgeFiles(userId, [file]);
  return NextResponse.json({ ok: true });
});
