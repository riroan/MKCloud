import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ApiError, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fileKind } from "@/lib/file-kind";
import { deviceOf, FILE_SELECT, getUsage, ownedFolderId, toFileItem } from "@/lib/files";
import { cleanName } from "@/lib/names";
import { removeStored, saveStream, TooLargeError } from "@/lib/storage";

export const dynamic = "force-dynamic";
// 큰 파일은 오래 걸림 — 플랫폼 기본 제한에 걸리지 않게 (자체 호스팅 standalone 에선 무제한)
export const maxDuration = 3600;

// POST /api/files/upload?name=<파일명>&type=<mime>&device=<mobile|desktop>&folderId=<폴더>
// 본문 = 파일 내용 그대로 (multipart 아님). 메모리에 올리지 않고 디스크로 바로 흘려보내므로
// GB 단위 파일도 받는다. 이 경로는 proxy.ts matcher 에서 빠져 있다 — proxy 가 본문을 10MB 까지만
// 버퍼링하기 때문 (proxyClientMaxBodySize). 인증·출처 확인은 withUser 가 한다.
export const POST = withUser(async (req, userId) => {
  const params = new URL(req.url).searchParams;
  const name = cleanName(params.get("name"));
  if (!name) throw new ApiError(400, "invalid_name");
  if (!req.body) throw new ApiError(400, "empty_body");

  // 폴더 보기에서 올리면 그 폴더에 바로 담는다
  const folderParam = params.get("folderId");
  const folderId = await ownedFolderId(userId, folderParam && /^\d{1,15}$/.test(folderParam) ? Number(folderParam) : null);

  const usage = await getUsage(userId);
  const remaining = usage.capacity - usage.used - usage.trash;
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > remaining) throw new ApiError(413, "quota_exceeded");

  const storeName = randomUUID();
  let size: number;
  try {
    size = await saveStream(req.body, userId, storeName, remaining);
  } catch (e) {
    if (e instanceof TooLargeError) throw new ApiError(413, "quota_exceeded");
    // 업로드 도중 연결이 끊긴 경우 등 — 반쯤 쓴 파일은 saveStream 이 지웠다
    throw new ApiError(400, "upload_failed");
  }

  try {
    const file = await prisma.file.create({
      data: {
        userId,
        name,
        storeName,
        size: BigInt(size),
        mime: (params.get("type") || "application/octet-stream").slice(0, 255),
        kind: fileKind(name),
        device: deviceOf(params.get("device")),
        folderId,
      },
      select: FILE_SELECT,
    });
    return NextResponse.json({ item: toFileItem(file) }, { status: 201 });
  } catch (e) {
    await removeStored(userId, storeName);
    throw e;
  }
});
