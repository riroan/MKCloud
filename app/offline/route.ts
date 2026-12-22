import { OFFLINE_HTML } from "@/lib/offline-page";

// GET /offline — 연결이 없을 때 보일 화면. 서비스 워커가 설치될 때 한 번 받아 기기에 넣어 둔다.
export const dynamic = "force-static";

export const GET = () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
