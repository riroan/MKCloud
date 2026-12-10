import { NextResponse } from "next/server";
import { ApiError, withUser } from "@/lib/api";
import { deviceOf, ownedFolderId } from "@/lib/files";
import { ingestStream } from "@/lib/ingest";
import { cleanName } from "@/lib/names";

export const dynamic = "force-dynamic";
// 큰 파일은 오래 걸림 — 플랫폼 기본 제한에 걸리지 않게 (자체 호스팅 standalone 에선 무제한)
export const maxDuration = 3600;

// POST /api/files/upload?name=<파일명>&type=<mime>&device=<mobile|desktop>&folderId=<폴더>
// 본문 = 파일 내용 그대로 (multipart 아님). 메모리에 올리지 않고 디스크로 바로 흘려보낸다.
// 작은 파일용 — 큰 파일은 끊겨도 이어 올릴 수 있는 /api/uploads (조각 업로드)를 쓴다.
// 이 경로는 proxy.ts matcher 에서 빠져 있다 — proxy 가 본문을 10MB 까지만 버퍼링하기 때문
// (proxyClientMaxBodySize). 인증·출처 확인은 withUser 가 한다.
export const POST = withUser(async (req, userId) => {
  const params = new URL(req.url).searchParams;
  const name = cleanName(params.get("name"));
  if (!name) throw new ApiError(400, "invalid_name");
  if (!req.body) throw new ApiError(400, "empty_body");

  // 폴더 보기에서 올리면 그 폴더에 바로 담는다
  const folderParam = params.get("folderId");
  const folderId = await ownedFolderId(userId, folderParam && /^\d{1,15}$/.test(folderParam) ? Number(folderParam) : null);

  const result = await ingestStream(userId, req.body, {
    name,
    mime: params.get("type") || "application/octet-stream",
    device: deviceOf(params.get("device")),
    folderId,
    declaredSize: Number(req.headers.get("content-length") ?? 0),
  });
  return NextResponse.json(result, { status: 201 });
});
