// Node 전용 (bcryptjs). Server Action / route handler / seed 스크립트에서만 import.
// middleware.ts는 lib/session.ts를 써야 Edge runtime 오류 안 남.
import bcrypt from "bcryptjs";

export { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SEC, signSession, verifySession } from "./session";
export type { SessionPayload } from "./session";

// bcrypt cost 12 — 2026년 기준 적절. 로그인 ~200ms.
const BCRYPT_COST = 12;

export async function hashPassword(plain: string, cost = BCRYPT_COST): Promise<string> {
  return bcrypt.hash(plain, cost);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// 존재하지 않는 계정 로그인 시에도 bcrypt.compare 를 한 번 수행해 응답 시간을 맞추기 위한
// 더미 해시 (같은 cost). 최초 1회만 생성.
let dummyHash: Promise<string> | null = null;
export function getDummyPasswordHash(): Promise<string> {
  dummyHash ??= bcrypt.hash("mkcloud-dummy-password-for-timing", BCRYPT_COST);
  return dummyHash;
}
