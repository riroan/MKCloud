"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { signSession, verifyPassword, getDummyPasswordHash } from "@/lib/auth";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";
import { setSessionCookie } from "@/lib/session-cookie";
import { clientIp, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, loginRateKey } from "@/lib/client-ip";

export type LoginState = { error: string | null };

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) {
    return { error: "이메일과 비밀번호를 확인해줘." };
  }
  const { email, password, next } = parsed.data;

  const rlKey = loginRateKey(await clientIp());
  const rl = rateLimitStatus(rlKey, LOGIN_FAIL_LIMIT);
  if (rl.limited) {
    const minutes = Math.max(1, Math.ceil(rl.retryAfterMs / 60_000));
    return { error: `로그인 시도가 너무 많아. ${minutes}분 뒤에 다시 해줘.` };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화: 계정이 없어도 더미 해시로 bcrypt 를 실행해 응답 시간을 비슷하게 유지
  const ok = await verifyPassword(password, user?.password ?? (await getDummyPasswordHash()));
  if (!user || !ok) {
    rateLimitHit(rlKey, LOGIN_WINDOW_MS);
    return { error: "이메일 또는 비밀번호가 맞지 않아." };
  }
  rateLimitReset(rlKey);

  await setSessionCookie(await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion }));
  redirect(isSafeInternalPath(next) ? next! : "/");
}

// open-redirect 방지: 내부 경로만. 브라우저는 "/\evil.com" 의 백슬래시를 슬래시로 바꿔
// "//evil.com" 으로 해석하므로 백슬래시·제어문자도 거부하고, 실제 파싱 결과의 origin 을 확인.
function isSafeInternalPath(p: string | undefined): boolean {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(p)) return false;
  try {
    const base = "http://mkcloud.internal";
    return new URL(p, base).origin === base;
  } catch {
    return false;
  }
}
