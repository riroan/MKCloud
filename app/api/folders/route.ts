import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { ownedFolderId } from "@/lib/files";
import { cleanName } from "@/lib/names";

const schema = z.object({
  name: z.string().max(255),
  parentId: z.number().int().nullable().optional(),
});

// POST /api/folders — 새 폴더
export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, schema);
  const name = cleanName(input.name);
  if (!name) throw new ApiError(400, "invalid_name");
  const parentId = await ownedFolderId(userId, input.parentId ?? null);
  const folder = await prisma.folder.create({
    data: { userId, name, parentId },
    select: { id: true, name: true, parentId: true },
  });
  return NextResponse.json({ folder }, { status: 201 });
});
