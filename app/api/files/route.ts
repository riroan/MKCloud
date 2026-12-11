import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { FILE_SELECT, toFileItem } from "@/lib/files";

const KINDS = ["note", "image", "video", "audio", "doc", "archive", "code", "other"] as const;

const query = z.object({
  // 숫자 = 그 폴더만 · root = 폴더에 안 담긴 것만 · 없음 = 전부
  folder: z.union([z.literal("root"), z.string().regex(/^\d{1,15}$/)]).optional(),
  q: z.string().trim().max(100).optional(),
  kind: z.enum(KINDS).optional(),
  starred: z.literal("1").optional(),
  // 1 = 휴지통에 있는 것만
  trash: z.literal("1").optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  // 이전 응답의 nextCursor — 그보다 오래된 것부터
  cursor: z.string().regex(/^\d{1,15}$/).optional(),
});

// GET /api/files — 목록 (최신순). 응답: { items: FileItem[], nextCursor: number | null }
//   ?folder=12|root  ?q=검색어(이름·메모 내용)  ?kind=image  ?starred=1  ?trash=1  ?limit=50  ?cursor=…
export const GET = withUser(async (req, userId) => {
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) throw new ApiError(400, "invalid", { issues: parsed.error.issues });
  const { folder, q, kind, starred, trash, limit, cursor } = parsed.data;

  const rows = await prisma.file.findMany({
    where: {
      userId,
      deletedAt: trash ? { not: null } : null,
      ...(folder ? { folderId: folder === "root" ? null : Number(folder) } : {}),
      ...(q ? { OR: [{ name: { contains: q } }, { text: { contains: q } }] } : {}),
      ...(kind ? { kind } : {}),
      ...(starred ? { starred: true } : {}),
      ...(cursor ? { id: { lt: Number(cursor) } } : {}),
    },
    select: FILE_SELECT,
    orderBy: { id: "desc" },
    take: limit + 1,
  });
  const items = rows.slice(0, limit).map(toFileItem);
  return NextResponse.json({ items, nextCursor: rows.length > limit ? items[items.length - 1].id : null });
});
