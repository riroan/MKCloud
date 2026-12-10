"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword, signSession, verifyPassword } from "@/lib/auth";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { clearSessionCookie, setSessionCookie } from "@/lib/session-cookie";

export type PasswordState = { error: string | null; done?: boolean };

const schema = z.object({
  current: z.string().min(1).max(200),
  next: z.string().min(8, "새 비밀번호는 8자 이상으로 해줘.").max(200),
});

// 비밀번호 변경 — 다른 기기의 로그인은 모두 끊기고(세션 버전 +1), 이 기기는 새 토큰으로 유지
export async function changePasswordAction(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const userId = await requireUserIdOrLogin();
  const parsed = schema.safeParse({ current: formData.get("current"), next: formData.get("next") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "입력을 확인해줘." };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(parsed.data.current, user.password))) {
    return { error: "현재 비밀번호가 맞지 않아." };
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { password: await hashPassword(parsed.data.next), sessionVersion: { increment: 1 } },
  });
  await setSessionCookie(await signSession({ sub: String(updated.id), email: updated.email, ver: updated.sessionVersion }));
  return { error: null, done: true };
}

// 모든 기기에서 로그아웃 (폰을 잃어버렸을 때) — 이 기기 포함
export async function logoutEverywhereAction() {
  const userId = await requireUserIdOrLogin();
  await prisma.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
  await clearSessionCookie();
  redirect("/login");
}
