import { NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api";
import { publish } from "@/lib/bus";
import { saveText, ingestStream } from "@/lib/ingest";
import { cleanName } from "@/lib/names";
import { userIdFromBearer } from "@/lib/token-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/gif": "gif",
  "image/webp": "webp",
  "video/quicktime": "mov",
  "video/mp4": "mp4",
  "application/pdf": "pdf",
  "text/plain": "txt",
};

// 이름 없이 온 파일: "공유 2026-12-10 15.40.12.jpg"
function fallbackName(mime: string): string {
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).replace(/:/g, ".");
  const ext = EXT[mime.split(";")[0].trim().toLowerCase()];
  return `공유 ${stamp}${ext ? `.${ext}` : ""}`;
}

// POST /api/inbox — 로그인 쿠키 없이 업로드 토큰으로 보내기 (아이폰 단축어의 "URL 콘텐츠 가져오기").
//   Authorization: Bearer mkc_…
//   · 본문이 파일 그대로      → 파일   (?name=파일명 또는 X-Filename 헤더, 없으면 날짜로 이름)
//   · Content-Type: text/plain → 메모 (2만 자가 넘으면 .txt 파일)
//   · application/json {"text": "…"} → 메모
//   · multipart/form-data      → 파일 필드는 파일로, text 필드는 메모로 (메모리에 올리므로 큰 파일엔 부적합)
// 올리기만 된다 — 이 토큰으로 목록을 읽거나 지울 수는 없다. proxy.ts matcher 에서 제외 (쿠키 없음).
export async function POST(req: Request) {
  const userId = await userIdFromBearer(req);
  if (userId === null) return errorResponse(401, "invalid_token");
  const device = "mobile";
  const type = (req.headers.get("content-type") ?? "application/octet-stream").toLowerCase();
  const url = new URL(req.url);

  // 이름을 붙여 보낸 것은 형식이 글이어도 파일이다
  const given = url.searchParams.get("name") ?? decodeHeader(req.headers.get("x-filename"));

  let count = 0;
  try {
    if (type.startsWith("multipart/form-data")) {
      // 필드에 이름이 없으면 읽지 못한다 (단축어에서 이름 칸을 비워 두면)
      const form = await req.formData().catch(() => {
        throw new ApiError(400, "invalid_form");
      });
      for (const [key, value] of form.entries()) {
        if (typeof value === "string") {
          if (key === "text" && value.trim()) {
            await saveText(userId, value.trim(), device);
            count++;
          }
          continue;
        }
        if (value.size === 0) continue;
        const name = cleanName(value.name) ?? fallbackName(value.type);
        await ingestStream(userId, value.stream(), { name, mime: value.type, device, folderId: null, declaredSize: value.size });
        count++;
      }
    } else if (type.startsWith("application/json") && !given) {
      const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
      const text = typeof body?.text === "string" ? body.text.trim() : "";
      if (!text) throw new ApiError(400, "empty_text");
      await saveText(userId, text, device);
      count++;
    } else if (type.startsWith("text/plain") && !given) {
      const text = (await req.text()).trim();
      if (!text) throw new ApiError(400, "empty_text");
      await saveText(userId, text, device);
      count++;
    } else {
      if (!req.body) throw new ApiError(400, "empty_body");
      const name = cleanName(given) ?? fallbackName(type);
      await ingestStream(userId, req.body, {
        name,
        mime: type,
        device,
        folderId: null,
        declaredSize: Number(req.headers.get("content-length") ?? 0),
      });
      count++;
    }
    if (count === 0) throw new ApiError(400, "nothing_to_save");
    return NextResponse.json({ ok: true, count }, { status: 201 });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e.status, e.code);
    throw e;
  } finally {
    if (count > 0) publish(userId); // 여러 개 중 뒤엣것이 실패했어도 앞에 저장된 것은 알린다
  }
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
