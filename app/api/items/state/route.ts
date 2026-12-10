import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { listStamp } from "@/lib/files";

export const dynamic = "force-dynamic";

// GET /api/items/state — 목록 변경 감지용 값. 열려 있는 화면이 몇 초마다 확인한다.
export const GET = withUser(async (_req, userId) => {
  return NextResponse.json({ stamp: await listStamp(userId) }, { headers: { "Cache-Control": "no-store" } });
});
