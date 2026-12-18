// GET /login/gate?next=... — Google 로그인 입구를 통과한 요청이면 세션을 구워 next 로.
// /login 페이지가 입구 헤더를 보면 여기로 보낸다. /api/ 아래에 두지 않는 이유는 lib/gate.ts 참고.
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { signSession } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session-cookie";
import { GATE_EMAIL_HEADER, isSafeInternalPath, pickGateUser } from "@/lib/gate";

export async function GET(req: Request) {
  const gateEmail = (await headers()).get(GATE_EMAIL_HEADER) ?? "";
  const users = gateEmail ? await prisma.user.findMany({ select: { id: true, email: true, sessionVersion: true } }) : [];
  const user = pickGateUser(users, gateEmail);
  if (!user) {
    // 입구 없이 들어왔거나(로컬) 고를 계정이 없음 → 비밀번호 로그인 화면 (?gate=0 으로 다시 안 오게)
    return NextResponse.redirect(new URL("/login?gate=0", req.url));
  }
  await setSessionCookie(await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion }));
  const next = new URL(req.url).searchParams.get("next") ?? undefined;
  return NextResponse.redirect(new URL(isSafeInternalPath(next) ? next! : "/", req.url));
}
