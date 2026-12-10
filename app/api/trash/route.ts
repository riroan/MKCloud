import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { emptyTrash } from "@/lib/purge";

// DELETE /api/trash — 휴지통 비우기
export const DELETE = withUser(async (_req, userId) => {
  return NextResponse.json({ ok: true, removed: await emptyTrash(userId) });
});
