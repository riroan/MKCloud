// Google 로그인 입구(oauth2-proxy, Traefik forwardAuth) 뒤에서 도는 자동 로그인.
// 입구를 통과한 요청에는 Traefik 이 X-Auth-Request-Email 을 덮어써서 넣는다 (클라이언트가 보낸 값은 버려짐).
// 주의: /api/·/s/·/_next/ 는 입구 없이 열려 있어 이 헤더를 믿으면 안 된다 — 그래서 자동 로그인은 /login/gate 에서만.

export const GATE_EMAIL_HEADER = "x-auth-request-email";

// 입구(oauth2-proxy)의 로그아웃 — 입구 쿠키를 지우고 /login 으로 (그러면 다시 Google 로그인부터)
export const GATE_SIGN_OUT_PATH = "/oauth2/sign_out?rd=%2Flogin";

// 입구가 알려준 이메일로 계정을 고른다. 같은 이메일이 없으면, 계정이 하나뿐일 때 그 계정
// (입구는 허용한 Google 계정만 들여보내므로 1인 전용인 지금은 그게 나).
// ponytail: 계정이 둘 이상이고 이메일이 다르면 못 고른다 — 그때는 User 에 googleEmail 칸을 두고 이어 붙일 것.
export function pickGateUser<T extends { email: string }>(users: T[], gateEmail: string): T | null {
  const email = gateEmail.trim().toLowerCase();
  if (!email) return null;
  return users.find((u) => u.email.toLowerCase() === email) ?? (users.length === 1 ? users[0] : null);
}

// open-redirect 방지: 내부 경로만. 브라우저는 "/\evil.com" 의 백슬래시를 슬래시로 바꿔
// "//evil.com" 으로 해석하므로 백슬래시·제어문자도 거부하고, 실제 파싱 결과의 origin 을 확인.
export function isSafeInternalPath(p: string | undefined): boolean {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(p)) return false;
  try {
    const base = "http://mkcloud.internal";
    return new URL(p, base).origin === base;
  } catch {
    return false;
  }
}
