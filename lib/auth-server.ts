// Route Handler / Server Action / 서버 컴포넌트 공용 인증 헬퍼.
// proxy.ts 가 1차로 막지만, 여기서도 세션 토큰을 직접 검증한다 (프록시가 우회되는 경우 대비).
// 요청당 한 번만 검증(React cache).
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySession, type SessionPayload } from "@/lib/session";
import { prisma } from "@/lib/db";

export const currentSession = cache(async (): Promise<SessionPayload | null> => {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;
  if (!session) return null;
  // 비밀번호 변경·"모든 기기에서 로그아웃" 으로 올라간 버전과 다르면 무효 (서명은 맞아도).
  const userId = Number.parseInt(session.sub, 10);
  if (!Number.isFinite(userId)) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
  if (!user || user.sessionVersion !== (session.ver ?? 0)) return null;
  return session;
});

export class Unauthenticated extends Error {}

export async function requireUserId(): Promise<number> {
  const session = await currentSession();
  const id = session ? Number.parseInt(session.sub, 10) : NaN;
  if (!Number.isFinite(id)) {
    throw new Unauthenticated();
  }
  return id;
}

// 페이지·서버 액션용: 로그인 안 돼 있으면 /login 으로 (API 라우트는 requireUserId + 401).
export async function requireUserIdOrLogin(): Promise<number> {
  const session = await currentSession();
  const id = session ? Number.parseInt(session.sub, 10) : NaN;
  if (!Number.isFinite(id)) {
    // 쿠키는 있는데 무효 = 비밀번호 변경·다른 기기 로그아웃으로 끊긴 세션 → 이유를 알려줌
    const hasCookie = !!(await cookies()).get(SESSION_COOKIE_NAME)?.value;
    redirect(hasCookie ? "/login?error=session" : "/login");
  }
  return id;
}
