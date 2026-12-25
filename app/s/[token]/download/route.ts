import { readFile } from "node:fs/promises";
import { isHeic } from "@/lib/file-kind";
import { thumbnail } from "@/lib/thumb";
import { redirectTo } from "@/lib/redirect";
import { verifyPassword } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { fileResponse, findShared } from "@/lib/files";
import { rateLimitHit, rateLimitStatus, rateLimitUndo } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

const notFound = () => Response.json({ error: "not_found" }, { status: 404 });

// GET /s/:token/download — 공유 링크로 내려받기 (로그인 없이). 휴지통에 있거나 만료됐으면 404.
// 비밀번호가 걸린 공유는 GET 으로 받을 수 없다 → 공유 페이지의 비밀번호 칸으로 보낸다.
// ?view=1 — 사진을 화면에 맞춰 줄인 것 (HEIC 도 브라우저가 볼 수 있게). 영상은 저장해 둔 첫 장면.
// ?inline=1 — 공유 페이지의 미리보기용. 안전한 형식(사진·영상·음악 등)만 inline, 나머지는 그대로 내려받기.
export async function GET(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const file = await findShared(token);
  if (!file) return notFound();
  if (file.sharePassword) return redirectTo(`/s/${token}`, 303);
  const params = new URL(req.url).searchParams;
  if (params.get("view") === "1" && (file.kind === "image" || (file.kind === "video" && file.width !== null))) {
    const path = await thumbnail(file.userId, file.storeName, file.kind === "image" ? "lg" : "sm", isHeic(file.name));
    if (path) {
      return new Response(new Uint8Array(await readFile(/*turbopackIgnore: true*/ path)), {
        headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" },
      });
    }
  }
  return fileResponse(req, file, params.get("inline") === "1" || params.get("view") === "1");
}

// POST /s/:token/download — 비밀번호가 걸린 공유: 폼으로 비밀번호를 보내면 내려준다.
// 무차별 대입을 늦추기 위해 IP 당 10분에 10번까지만 틀릴 수 있다.
export async function POST(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const file = await findShared(token);
  if (!file) return notFound();
  if (!file.sharePassword) return fileResponse(req, file, false);

  const key = `share:${await clientIp()}`;
  const back = (error: string) => redirectTo(`/s/${token}?error=${error}`, 303);
  const form = await req.formData().catch(() => null);
  const password = form?.get("password");
  if (rateLimitStatus(key, 10).limited) return back("limit");
  rateLimitHit(key, 10 * 60 * 1000);
  if (typeof password !== "string" || !(await verifyPassword(password.slice(0, 100), file.sharePassword))) return back("password");
  rateLimitUndo(key);
  return fileResponse(req, file, false);
}
