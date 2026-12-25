import { NextResponse } from "next/server";
import { ApiError, notFound, withUser } from "@/lib/api";
import { publish } from "@/lib/bus";
import { diskFull, inTurn, registerStored } from "@/lib/ingest";
import { isDiskFull } from "@/lib/storage";
import { appendChunk, finishPartial, partialInfo, removePartial } from "@/lib/partial";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

type Ctx = { params: Promise<{ id: string }> };

// GET /api/uploads/:id — 지금까지 받은 크기 (이어 올릴 위치)
export const GET = withUser<Ctx>(async (_req, userId, ctx) => {
  const info = await partialInfo(userId, (await ctx.params).id);
  if (!info) throw notFound();
  return NextResponse.json({ offset: info.offset, size: info.meta.size });
});

// PATCH /api/uploads/:id?offset=N — 조각 이어 붙이기. offset 이 서버가 가진 크기와 다르면 409 로 실제 위치를 알려준다.
// 다 받으면 항목으로 등록하고 {item, duplicate} 를 돌려준다. proxy.ts matcher 에서 제외 (본문 버퍼링 방지).
export const PATCH = withUser<Ctx>(
  async (req, userId, ctx) => {
    const { id } = await ctx.params;
    const info = await partialInfo(userId, id);
    if (!info) throw notFound();
    const offset = Number(new URL(req.url).searchParams.get("offset"));
    if (!Number.isInteger(offset) || offset !== info.offset) {
      throw new ApiError(409, "offset_mismatch", { offset: info.offset });
    }

    let received = info.offset;
    if (req.body && info.offset < info.meta.size) {
      received = await appendChunk(userId, id, req.body, info.meta.size - info.offset).catch((e) => {
        throw isDiskFull(e) ? diskFull() : e;
      });
    }
    if (received < info.meta.size) return NextResponse.json({ offset: received });

    const result = await inTurn(userId, async () => registerStored({
      userId,
      storeName: id,
      name: info.meta.name,
      size: info.meta.size,
      hash: await finishPartial(userId, id),
      mime: info.meta.mime,
      device: info.meta.device,
      folderId: info.meta.folderId,
    }));
    publish(userId);
    return NextResponse.json(result, { status: 201 });
  },
  { notify: false },
);

// DELETE /api/uploads/:id — 올리던 것 취소
export const DELETE = withUser<Ctx>(
  async (_req, userId, ctx) => {
    await removePartial(userId, (await ctx.params).id);
    return NextResponse.json({ ok: true });
  },
  { notify: false },
);
