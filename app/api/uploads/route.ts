import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, parseBody, withUser } from "@/lib/api";
import { deviceOf, ownedFolderId } from "@/lib/files";
import { checkRoom, diskFull } from "@/lib/ingest";
import { isDiskFull } from "@/lib/storage";
import { cleanName } from "@/lib/names";
import { CHUNK_BYTES, createPartial, partialBytes, sweepPartials } from "@/lib/partial";

const schema = z.object({
  name: z.string().max(1000),
  type: z.string().max(255).optional(),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  device: z.string().optional(),
  folderId: z.number().int().nullable().optional(),
});

// POST /api/uploads — 조각 업로드 시작. 큰 파일을 8MB 조각으로 나눠 보내고, 끊기면 받은 데서 이어 보낸다.
//   1) POST  /api/uploads              {name, type, size, device, folderId} → {id, chunkSize}
//   2) PATCH /api/uploads/:id?offset=N  본문 = 조각 → {offset} … 마지막 조각이면 {item, duplicate}
//   3) GET   /api/uploads/:id           → {offset}  (끊긴 뒤 어디까지 받았는지)
export const POST = withUser(
  async (req, userId) => {
    const input = await parseBody(req, schema);
    const name = cleanName(input.name);
    if (!name) throw new ApiError(400, "invalid_name");
    await sweepPartials(userId);
    // 올리는 중인 다른 조각 업로드도 자리를 차지한다
    await checkRoom(userId, input.size, await partialBytes(userId));
    const id = await createPartial(userId, {
      name,
      mime: input.type || "application/octet-stream",
      size: input.size,
      device: deviceOf(input.device),
      folderId: await ownedFolderId(userId, input.folderId ?? null),
    }).catch((e) => {
      throw isDiskFull(e) ? diskFull() : e;
    });
    return NextResponse.json({ id, chunkSize: CHUNK_BYTES }, { status: 201 });
  },
  { notify: false },
);
