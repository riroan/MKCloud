"use server";

import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { signSession, verifyPassword, getDummyPasswordHash } from "@/lib/auth";
import { rateLimitHit, rateLimitReset, rateLimitStatus, rateLimitUndo } from "@/lib/rate-limit";
import { setSessionCookie } from "@/lib/session-cookie";
import { isSafeInternalPath } from "@/lib/gate";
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

  rateLimitHit(rlKey, LOGIN_WINDOW_MS); // 확인하기 전에 센다 — 한꺼번에 보낸 것들이 다 통과하지 않게
  const user = await prisma.user.findUnique({ where: { email } }).catch((e) => {
    rateLimitUndo(rlKey); // 확인하지 못한 것은 틀린 것이 아니다
    throw e;
  });
  // 타이밍 공격 완화: 계정이 없어도 더미 해시로 bcrypt 를 실행해 응답 시간을 비슷하게 유지
  const ok = await verifyPassword(password, user?.password ?? (await getDummyPasswordHash()));
  if (!user || !ok) {
    return { error: "이메일 또는 비밀번호가 맞지 않아." };
  }
  rateLimitReset(rlKey);

  await setSessionCookie(await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion }));
  // replace — 로그인한 뒤 뒤로 가면 로그인 화면이 다시 나오지 않게
  redirect(isSafeInternalPath(next) ? next! : "/", RedirectType.replace);
}
