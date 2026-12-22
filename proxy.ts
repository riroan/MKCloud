// 인증 프록시 (Next.js 16: middleware → proxy).
// - /login(·/login/gate: Google 입구 자동 로그인), 공유 페이지(/s/…), 정적 자산은 통과
// - 그 외는 세션 쿠키 검증. 없거나 무효면 페이지는 /login 으로, API 는 401 JSON.
// 여기서는 서명만 확인하고, 세션 버전(DB) 확인과 사용자 식별은 각 서버 코드가 다시 한다 (lib/auth-server.ts).
import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_MAX_AGE_SEC,
  SESSION_RENEW_AFTER_SEC,
  signSession,
  verifySession,
} from "@/lib/session";

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname === "/login" || pathname === "/login/gate") return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;

  if (!session) {
    // API 토큰(Bearer) 요청은 라우트 핸들러(withUser)가 토큰과 권한을 직접 확인한다
    if (pathname.startsWith("/api/") && /^Bearer\s+mkc_/i.test(req.headers.get("authorization") ?? "")) {
      return NextResponse.next();
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    }
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const fromPath = pathname + search;
    if (fromPath !== "/") loginUrl.searchParams.set("next", fromPath);
    return NextResponse.redirect(loginUrl);
  }

  const res = NextResponse.next();

  // 쓰고 있는 세션은 7일마다 새 토큰으로 (30일 고정 만료 → 쓰는 동안은 안 끊김).
  // 버전(ver)은 그대로 실어서, 이미 무효화된 세션이 이걸로 되살아나지 않음.
  if (session.iat && Date.now() / 1000 - session.iat > SESSION_RENEW_AFTER_SEC) {
    const fresh = await signSession({ sub: session.sub, email: session.email, ver: session.ver });
    res.cookies.set({ name: SESSION_COOKIE_NAME, value: fresh, maxAge: SESSION_MAX_AGE_SEC, ...SESSION_COOKIE_OPTIONS });
  }
  return res;
}

export const config = {
  matcher: [
    /*
     * 다음 경로는 제외:
     * - _next/static, _next/image, favicon, 아이콘, 시작 화면(splash), 오프라인 화면(sw.js, offline), manifest: 로그인 전에도 필요 (홈 화면에 추가)
     * - api/health: k8s 프로브
     * - api/files/upload: proxy 를 거치면 본문이 10MB 까지만 버퍼링돼 큰 파일이 잘림
     *   (proxyClientMaxBodySize). 인증은 라우트 핸들러(withUser)가 직접 한다.
     * - api/uploads: 조각 업로드 — 같은 이유 (조각마다 본문을 통째로 복제하지 않게)
     * - api/inbox: 업로드 토큰(Bearer)으로 보내는 단축어용 주소 — 쿠키가 없다
     * - s/: 공유 링크 (/s/<token>, 페이지가 토큰을 직접 확인)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon|apple-icon|splash/|sw\\.js|offline$|api/health|api/files/upload|api/uploads|api/inbox|s/).*)",
  ],
};
