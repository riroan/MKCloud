// Route Handler 공통 뼈대 — 인증·ID 파싱·본문 검증·에러 응답을 한곳에.
// 응답 형태: 401 {error:"unauthenticated"} · 400 {error:"invalid_id"} ·
// 400 {error:"invalid", issues} · 404 {error:"not_found"}.
import { NextResponse } from "next/server";
import type { z } from "zod";
import { requireUserId } from "@/lib/auth-server";
import { publish } from "@/lib/bus";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export const notFound = () => new ApiError(404, "not_found");

export function errorResponse(status: number, code: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: code, ...extra }, { status });
}

// 요청의 Origin 이 이 서버(Host / 리버스 프록시의 X-Forwarded-Host)와 같은지.
// 쿠키는 SameSite=Lax 지만 2중 방어로 다른 출처의 쓰기 요청을 거절한다.
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // 브라우저가 아닌 클라이언트
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = [req.headers.get("host"), req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()];
  return allowed.some((h) => h && h === host);
}

// 핸들러를 감싸 로그인 사용자 id 를 넘김. 핸들러 안에서 ApiError 를 throw 하면 그대로 JSON 응답.
// 쓰기 요청이 성공하면 열려 있는 화면들에 변경을 알린다 (lib/bus.ts). 조각 업로드처럼 요청마다
// 알릴 필요가 없는 라우트는 notify: false 로 끄고 필요한 때 직접 publish 한다.
export function withUser<C = unknown>(
  handler: (req: Request, userId: number, ctx: C) => Promise<Response>,
  options: { notify?: boolean } = {},
) {
  return async (req: Request, ctx: C): Promise<Response> => {
    if (!["GET", "HEAD"].includes(req.method) && !isSameOrigin(req)) {
      return errorResponse(403, "bad_origin");
    }
    let userId: number;
    try {
      userId = await requireUserId();
    } catch {
      return errorResponse(401, "unauthenticated");
    }
    try {
      const res = await handler(req, userId, ctx);
      if (options.notify !== false && res.ok && !["GET", "HEAD"].includes(req.method)) publish(userId);
      return res;
    } catch (e) {
      if (e instanceof ApiError) return errorResponse(e.status, e.code, e.extra);
      throw e;
    }
  };
}

export type IdCtx = { params: Promise<{ id: string }> };

// /[id] 경로 파라미터 → 정수. 아니면 400 invalid_id.
export async function idParam(ctx: IdCtx): Promise<number> {
  const raw = (await ctx.params).id;
  if (!/^\d{1,15}$/.test(raw)) throw new ApiError(400, "invalid_id");
  return Number.parseInt(raw, 10);
}

// JSON 본문을 스키마로 검증. 실패하면 400 invalid + issues.
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError(400, "invalid", { issues: parsed.error.issues.map((i) => i.message) });
  }
  return parsed.data;
}
