import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker에 최소 노드 번들만 넣기 위해 standalone 출력. Dockerfile이 이 디렉토리 사용.
  output: "standalone",

  // 썸네일 생성용 네이티브 모듈 — 번들하지 않고 node_modules 에서 그대로 로드
  serverExternalPackages: ["sharp"],

  // HEIC 풀기는 따로 띄운 스레드에서만 불러 번들러가 모른다 (lib/heic.ts) — standalone 에 직접 넣는다
  outputFileTracingIncludes: {
    "/**": ["./node_modules/heic-decode/**", "./node_modules/libheif-js/**"],
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // 개인용 앱 — 로그인 화면·공유 링크가 검색엔진에 색인되지 않게
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // 다른 사이트의 iframe 안에 넣지 못하게 (클릭재킹)
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
          // 공유 링크(/s/<token>)의 토큰이 외부 사이트로 새지 않게 출처만 보냄
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // HTTPS(Ingress TLS) 에서만 의미 — HTTP 로 접속하면 브라우저가 무시
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default nextConfig;
