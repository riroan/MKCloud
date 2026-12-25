// Route Handler 공통 뼈대 — 인증·ID 파싱·본문 검증·에러 응답을 한곳에.
// 응답 형태: 401 {error:"unauthenticated"} · 400 {error:"invalid_id"} ·
// 400 {error:"invalid", issues} · 404 {error:"not_found"}.
import { NextResponse } from "next/server";
import type { z } from "zod";
import { requireUserId, Unauthenticated } from "@/lib/auth-server";
import { publish } from "@/lib/bus";
import { scopeAllows } from "@/lib/scopes";
import { hasBearer, tokenFromBearer } from "@/lib/token-auth";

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

// 로그인 쿠키, 또는 API 토큰(Authorization: Bearer mkc_…)으로 사용자를 찾는다.
// 토큰은 권한(scope)이 이 메서드를 허락해야 하고, sessionOnly 라우트(토큰 관리 등)에는 못 쓴다.
async function authenticate(req: Request, sessionOnly: boolean): Promise<number | Response> {
  if (hasBearer(req) && !sessionOnly) {
    const token = await tokenFromBearer(req);
    if (!token) return errorResponse(401, "invalid_token");
    if (!scopeAllows(token.scope, req.method)) return errorResponse(403, "insufficient_scope", { scope: token.scope });
    return token.userId;
  }
  try {
    return await requireUserId();
  } catch (e) {
    // DB 가 잠깐 안 되는 것까지 401 로 답하면 화면은 로그인이 끝난 줄 알고 나가 버린다 (5xx 면 다시 시도한다)
    if (e instanceof Unauthenticated) return errorResponse(401, "unauthenticated");
    throw e;
  }
}

// 핸들러를 감싸 로그인 사용자 id 를 넘김. 핸들러 안에서 ApiError 를 throw 하면 그대로 JSON 응답.
// 쓰기 요청이 성공하면 열려 있는 화면들에 변경을 알린다 (lib/bus.ts). 조각 업로드처럼 요청마다
// 알릴 필요가 없는 라우트는 notify: false 로 끄고 필요한 때 직접 publish 한다.
export function withUser<C = unknown>(
  handler: (req: Request, userId: number, ctx: C) => Promise<Response>,
  options: { notify?: boolean; sessionOnly?: boolean } = {},
) {
  return async (req: Request, ctx: C): Promise<Response> => {
    if (!["GET", "HEAD"].includes(req.method) && !isSameOrigin(req)) {
      return errorResponse(403, "bad_origin");
    }
    const auth = await authenticate(req, options.sessionOnly ?? false);
    if (auth instanceof Response) return auth;
    const userId = auth;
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
