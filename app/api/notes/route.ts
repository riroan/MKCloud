import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { deviceOf, type FileItem } from "@/lib/files";
import { createNote } from "@/lib/ingest";
import { createOnce } from "@/lib/once";

const schema = z.object({
  text: z.string().trim().min(1).max(20_000),
  device: z.string().optional(),
  /** 보낸 쪽이 붙인 표 — 같은 key 로 다시 오면 새로 저장하지 않고 처음 결과를 돌려준다 */
  key: z.string().max(64).optional(),
});

const once = createOnce<FileItem>();

// POST /api/notes — 텍스트·링크 메모 보내기
export const POST = withUser(async (req, userId) => {
  const { text, device, key } = await parseBody(req, schema);
  const create = () => createNote(userId, text, deviceOf(device));
  const item = await (key ? once(`${userId}:${key}`, create) : create());
  return NextResponse.json({ item }, { status: 201 });
});
