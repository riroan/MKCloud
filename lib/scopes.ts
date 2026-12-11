// API 토큰 권한 — DB 없이 판정만 (테스트하기 쉽게 따로 둔다).
// upload = /api/inbox 로 보내기만 · read = 조회·내려받기(GET) · full = 고치기·지우기까지.
export const SCOPES = ["upload", "read", "full"] as const;
export type Scope = (typeof SCOPES)[number];

/** 이 권한으로 /api 의 이 메서드를 쓸 수 있는지 (/api/inbox 는 권한 상관없이 된다) */
export function scopeAllows(scope: string, method: string): boolean {
  if (scope === "full") return true;
  return scope === "read" && (method === "GET" || method === "HEAD");
}
