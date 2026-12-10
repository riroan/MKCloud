// Edge runtime 호환. middleware.ts에서 사용.
// jose만 씀 (bcryptjs는 Node 전용이라 여기서 안 씀).
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "mkcloud-session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30일

export type SessionPayload = {
  sub: string;
  email: string;
  // User.sessionVersion — 서버가 DB 값과 비교해 다르면 무효 (예전 토큰은 ver 없음 = 0)
  ver?: number;
  // 발급 시각(초) — verifySession 이 채움. 오래된 토큰을 조용히 새로 발급하는 데 씀.
  iat?: number;
};

// 세션 쿠키 공통 옵션 (proxy·서버 액션 양쪽에서 같은 값)
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// 7일 넘은 토큰은 쓰는 중에 새로 발급 (sliding).
export const SESSION_RENEW_AFTER_SEC = 60 * 60 * 24 * 7;

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET missing or too short. Generate: openssl rand -base64 32");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ sub: payload.sub, email: payload.email, ver: payload.ver ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(getSecret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      return null;
    }
    const ver = typeof payload.ver === "number" ? payload.ver : 0;
    return { sub: payload.sub, email: payload.email, ver, iat: payload.iat };
  } catch {
    return null;
  }
}
