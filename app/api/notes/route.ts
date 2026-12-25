import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, withUser } from "@/lib/api";
import { deviceOf } from "@/lib/files";
import { saveText } from "@/lib/ingest";
import { TEXT_MAX } from "@/lib/note";

const schema = z.object({
  text: z.string().trim().min(1).max(TEXT_MAX),
  device: z.string().optional(),
  /** 보낸 쪽이 붙인 표 — 같은 key 로 다시 오면 새로 저장하지 않고 처음 결과를 돌려준다 */
  key: z.string().max(64).optional(),
});

// POST /api/notes — 텍스트·링크 메모 보내기. 2만 자가 넘으면 .txt 파일로 저장한다
export const POST = withUser(async (req, userId) => {
  const { text, device, key } = await parseBody(req, schema);
  const item = await saveText(userId, text, deviceOf(device), key);
  return NextResponse.json({ item }, { status: 201 });
});
