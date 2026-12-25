import { NextResponse } from "next/server";
import { ApiError, notFound, withUser } from "@/lib/api";
import { publish } from "@/lib/bus";
import { diskFull, inTurn, recoverPlaced, registered, registerStored, type Ingested } from "@/lib/ingest";
import { isDiskFull } from "@/lib/storage";
import { appendChunk, hashPartial, partialInfo, partialMeta, removePartial } from "@/lib/partial";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

type Ctx = { params: Promise<{ id: string }> };

// 다 받아 등록했는데 그 답이 폰에 닿지 못하면(100% 에서 화면이 꺼지는 등) 폰은 다시 묻는다. 모른다고 하면 처음부터 다시 올린다.
// 같은 내용이 이미 있어 새로 만들지 않은 경우는 DB 에 흔적이 없으니 최근 것을 기억해 둔다
const recent = new Map<string, Ingested>();
function remember(userId: number, id: string, result: Ingested) {
  recent.set(`${userId}:${id}`, result);
  if (recent.size > 100) recent.delete(recent.keys().next().value!);
}

async function finished(userId: number, id: string): Promise<Ingested | null> {
  const known = recent.get(`${userId}:${id}`);
  if (known) return known;
  const item = await registered(userId, id, id);
  return item && { item, duplicate: false };
}

/** 올리던 것을 찾는다. 못 찾으면 줄을 서서 다시 본다 — 바로 지금 등록하는 중이면 받아 둔 자리에도 DB 에도 아직 없다 */
async function find(userId: number, id: string): Promise<{ done: Ingested; info?: never } | { done?: never; info: NonNullable<Awaited<ReturnType<typeof partialInfo>>> }> {
  const info = await partialInfo(userId, id);
  if (info) return { info };
  return inTurn(userId, async () => {
    const done = await finished(userId, id);
    if (done) return { done };
    const meta = await partialMeta(userId, id);
    if (meta) await recoverPlaced(userId, id, meta.size);
    const info = await partialInfo(userId, id);
    if (!info) throw notFound();
    return { info };
  });
}

// GET /api/uploads/:id — 지금까지 받은 크기 (이어 올릴 위치)
export const GET = withUser<Ctx>(async (_req, userId, ctx) => {
  const { id } = await ctx.params;
  const found = await find(userId, id);
  if (found.done) return NextResponse.json(found.done);
  const { info } = found;
  return NextResponse.json({ offset: info.offset, size: info.meta.size });
});

// PATCH /api/uploads/:id?offset=N — 조각 이어 붙이기. offset 이 서버가 가진 크기와 다르면 409 로 실제 위치를 알려준다.
// 다 받으면 항목으로 등록하고 {item, duplicate} 를 돌려준다. proxy.ts matcher 에서 제외 (본문 버퍼링 방지).
export const PATCH = withUser<Ctx>(
  async (req, userId, ctx) => {
    const { id } = await ctx.params;
    const found = await find(userId, id);
    if (found.done) return NextResponse.json(found.done, { status: 201 });
    const { info } = found;
    const offset = Number(new URL(req.url).searchParams.get("offset"));
    if (!Number.isInteger(offset) || offset !== info.offset) {
      throw new ApiError(409, "offset_mismatch", { offset: info.offset });
    }

    let received = info.offset;
    if (req.body && info.offset < info.meta.size) {
      received = await appendChunk(userId, id, req.body, offset, info.meta.size).catch((e) => {
        throw isDiskFull(e) ? diskFull() : e;
      });
    }
    if (received < info.meta.size) return NextResponse.json({ offset: received });

    // 해시는 줄 서기 전에 — 몇 GB 를 읽는 동안 뒤에 온 사진들이 기다리지 않게
    const hash = await hashPartial(userId, id).catch(() => null);
    const result = await inTurn(userId, async () => {
      // 답이 끊겨 다시 보낸 요청이면 앞 요청이 벌써 끝냈을 수 있다
      const done = await finished(userId, id);
      if (done) {
        await removePartial(userId, id);
        return done;
      }
      if (!hash) throw notFound();
      const { name, size, mime, device, folderId } = info.meta;
      const ingested = await registerStored({ userId, bodyId: id, storeName: id, name, size, hash, mime, device, folderId });
      remember(userId, id, ingested);
      await removePartial(userId, id);
      return ingested;
    });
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
