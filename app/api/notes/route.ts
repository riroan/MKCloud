import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { deviceOf } from "@/lib/files";
import { createNote } from "@/lib/ingest";

const schema = z.object({
  text: z.string().trim().min(1).max(20_000),
  device: z.string().optional(),
});

// POST /api/notes — 텍스트·링크 메모 보내기
export const POST = withUser(async (req, userId) => {
  const { text, device } = await parseBody(req, schema);
  return NextResponse.json({ item: await createNote(userId, text, deviceOf(device)) }, { status: 201 });
});
