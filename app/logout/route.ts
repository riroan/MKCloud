// POST /logout — 로그아웃 (?all=1 이면 모든 기기: 세션 버전 +1).
// Google 입구 뒤라면 입구 쿠키(.riroan.com 전체)도 지운다. 안 그러면 /login 이 입구 헤더를 보고 곧바로 다시 로그인시킨다.
// 서버 액션 대신 일반 폼 POST — 서버 액션의 redirect 는 Next 밖 주소(/oauth2/…)를 RSC 로 먼저 불러 보려 해서.
import { headers } from "next/headers";
import { errorResponse, isSameOrigin } from "@/lib/api";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { GATE_EMAIL_HEADER, GATE_SIGN_OUT_PATH } from "@/lib/gate";
import { redirectTo } from "@/lib/redirect";
import { clearSessionCookie } from "@/lib/session-cookie";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorResponse(403, "bad_origin");
  if (new URL(req.url).searchParams.get("all") === "1") {
    const userId = await requireUserIdOrLogin();
    await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
  }
  await clearSessionCookie();
  return redirectTo((await headers()).has(GATE_EMAIL_HEADER) ? GATE_SIGN_OUT_PATH : "/login", 303);
}
