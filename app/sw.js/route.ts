import { createHash } from "node:crypto";
import { OFFLINE_HTML } from "@/lib/offline-page";

// GET /sw.js — 서비스 워커. 하는 일은 하나: 앱 화면을 여는데 연결이 안 되면 /offline 화면을 대신 보여준다.
// 목록·파일은 기기에 저장하지 않는다 (낡은 화면이 보이거나 내용이 남지 않게).
export const dynamic = "force-static";

// 화면이 바뀌면 파일 내용도 바뀌어 브라우저가 새로 설치한다
const VERSION = createHash("sha256").update(OFFLINE_HTML).digest("hex").slice(0, 12);

const SW = `const CACHE = "mkcloud-offline-${VERSION}";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request("/offline", { cache: "reload" }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("mkcloud-offline-") && key !== CACHE) await caches.delete(key);
    // 워커가 깨어나는 동안 요청을 먼저 보내 둔다 — 화면 여는 게 느려지지 않게
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate" || e.request.method !== "GET") return;
  const { pathname } = new URL(e.request.url);
  // 내려받기·공유 페이지는 건드리지 않는다
  if (pathname.startsWith("/api/") || pathname.startsWith("/s/")) return;
  e.respondWith((async () => {
    const offline = () => caches.match("/offline", { cacheName: CACHE });
    try {
      const res = (await e.preloadResponse) || (await fetch(e.request));
      // 서버를 새로 띄우는 동안 앞단이 주는 오류도 연결 안 됨으로 — 살아나면 저절로 돌아온다
      if (res.status === 502 || res.status === 503 || res.status === 504) return (await offline()) || res;
      return res;
    } catch (err) {
      const page = await offline();
      if (page) return page;
      throw err;
    }
  })());
});
`;

export const GET = () => new Response(SW, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
