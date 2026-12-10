import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, parseBody, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { deviceOf, FILE_SELECT, getUsage, toFileItem } from "@/lib/files";

const schema = z.object({
  text: z.string().trim().min(1).max(20_000),
  device: z.string().optional(),
});

// POST /api/notes — 텍스트·링크 메모 보내기. 본문은 DB 에만 저장 (디스크 파일 없음).
export const POST = withUser(async (req, userId) => {
  const { text, device } = await parseBody(req, schema);
  const size = Buffer.byteLength(text, "utf8");
  const usage = await getUsage(userId);
  if (usage.used + usage.trash + size > usage.capacity) throw new ApiError(413, "quota_exceeded");

  // 이름 = 첫 줄 (다운로드·공유 때 파일명으로 쓰임)
  const firstLine = text.split("\n")[0].replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 60) || "메모";
  const file = await prisma.file.create({
    data: {
      userId,
      name: firstLine,
      storeName: randomUUID(),
      size: BigInt(size),
      mime: "text/plain",
      kind: "note",
      text,
      device: deviceOf(device),
    },
    select: FILE_SELECT,
  });
  return NextResponse.json({ item: toFileItem(file) }, { status: 201 });
});
