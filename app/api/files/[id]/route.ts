import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, idParam, notFound, parseBody, withUser, type IdCtx } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fileKind } from "@/lib/file-kind";
import { hashPassword } from "@/lib/auth";
import { FILE_SELECT, ownedFolderId, toFileItem } from "@/lib/files";
import { noteName } from "@/lib/ingest";
import { cleanName } from "@/lib/names";
import { NOTE_MAX } from "@/lib/note";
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
  // 공유 만료: 지금부터 몇 시간 뒤 (null = 끌 때까지). 공유 중일 때만 의미가 있다
  shareExpiresHours: z.number().int().min(1).max(24 * 365).nullable().optional(),
  // 공유 비밀번호 (null = 없앰)
  sharePassword: z.string().min(1).max(100).nullable().optional(),
  // 메모 본문 고치기 (메모에만)
  text: z.string().trim().min(1).max(NOTE_MAX).optional(),
  // 고치기 시작할 때의 본문. 그사이 다른 기기에서 바뀌었으면 덮지 않고 409 changed
  baseText: z.string().max(NOTE_MAX).optional(),
});

// PATCH /api/files/:id — 이름 변경 · 휴지통/복원 · 공유(켜기/끄기·만료·비밀번호) · 폴더 이동 · 즐겨찾기 · 메모 수정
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
    shareExpiresAt?: Date | null;
    sharePassword?: string | null;
    text?: string;
    size?: bigint;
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
    if (input.deleted) Object.assign(data, { shareToken: null, shareExpiresAt: null, sharePassword: null });
  }
  if (input.text !== undefined) {
    if (file.text === null) throw new ApiError(400, "not_a_note");
    const text = input.text.normalize("NFC"); // lib/ingest.ts saveText 와 같게
    if (input.baseText !== undefined && file.text !== input.baseText && file.text !== text) throw new ApiError(409, "changed");
    data.text = text;
    data.size = BigInt(Buffer.byteLength(text, "utf8"));
    data.name = noteName(text);
  }
  if (input.shared !== undefined) {
    if (input.shared && (file.deletedAt || data.deletedAt)) throw new ApiError(400, "in_trash");
    // 기한이 지난 링크는 되살리지 않고 새로 만든다 — 예전에 링크를 받은 사람까지 다시 열게 되지 않게
    const live = file.shareToken !== null && (file.shareExpiresAt === null || file.shareExpiresAt > new Date());
    data.shareToken = !input.shared ? null : live ? file.shareToken : randomBytes(24).toString("base64url");
    if (!input.shared) Object.assign(data, { shareExpiresAt: null, sharePassword: null });
    // 걸려 있던 비밀번호는 없애라고 할 때만 없앤다 — 기한이 지난 줄 모르고 저장했다가 누구나 열게 되지 않게
    else if (!live) data.shareExpiresAt = null;
  }
  const sharing = data.shareToken !== undefined ? data.shareToken !== null : file.shareToken !== null;
  if (sharing && input.shareExpiresHours !== undefined) {
    data.shareExpiresAt = input.shareExpiresHours === null ? null : new Date(Date.now() + input.shareExpiresHours * 3_600_000);
  }
  if (sharing && input.sharePassword !== undefined) {
    data.sharePassword = input.sharePassword === null ? null : await hashPassword(input.sharePassword, 10);
  }
  if (input.folderId !== undefined) data.folderId = await ownedFolderId(userId, input.folderId);
  if (input.starred !== undefined) data.starred = input.starred;

  const updated = await prisma.file.update({ where: { id }, data, select: FILE_SELECT });
  return NextResponse.json({ item: toFileItem(updated) });
});

// GET /api/files/:id — 항목 하나 (휴지통에 있는 것도). 응답: { item: FileItem }
export const GET = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const row = await prisma.file.findFirst({ where: { id, userId }, select: FILE_SELECT });
  if (!row) throw notFound();
  return NextResponse.json({ item: toFileItem(row) });
});

// DELETE /api/files/:id — 완전 삭제 (디스크에서도 지움). 휴지통에 있는 것만
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const file = await prisma.file.findFirst({ where: { id, userId } });
  if (!file) throw notFound();
  if ((await purgeFiles(userId, [file])) === 0) throw new ApiError(409, "not_in_trash");
  return NextResponse.json({ ok: true });
});
