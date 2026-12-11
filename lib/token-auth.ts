// API 토큰 (Authorization: Bearer mkc_…) — 아이폰 단축어·다른 서비스 등 쿠키 없는 클라이언트용.
// 권한(scope): upload = /api/inbox 로 보내기만 · read = 조회·내려받기(GET) · full = 고치기·지우기까지.
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

const PREFIX = "mkc_";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** 새 토큰 원문 — 만들 때 한 번만 보여주고 DB 에는 해시만 둔다 */
export function newToken(): string {
  return PREFIX + randomBytes(24).toString("base64url");
}

/** 요청에 Bearer 토큰이 붙어 있는지 (맞는지는 따지지 않음) */
export const hasBearer = (req: Request) => /^Bearer\s+mkc_/i.test(req.headers.get("authorization") ?? "");

/** 요청의 Bearer 토큰이 가리키는 사용자와 권한. 없거나 틀리면 null. */
export async function tokenFromBearer(req: Request): Promise<{ userId: number; scope: string } | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m || !m[1].startsWith(PREFIX)) return null;
  const row = await prisma.apiToken.findUnique({
    where: { tokenHash: hashToken(m[1]) },
    select: { id: true, userId: true, scope: true },
  });
  if (!row) return null;
  await prisma.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  return { userId: row.userId, scope: row.scope };
}

/** 요청의 Bearer 토큰이 가리키는 사용자. 없거나 틀리면 null. (권한 상관없이 — 보내기 전용 주소용) */
export async function userIdFromBearer(req: Request): Promise<number | null> {
  return (await tokenFromBearer(req))?.userId ?? null;
}
