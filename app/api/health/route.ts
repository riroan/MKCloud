import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// k8s 프로브용 헬스체크 (인증 없음 — proxy.ts matcher 에서 제외).
// - GET /api/health?probe=live  : 프로세스가 응답만 하면 200 (liveness). DB 장애로 pod 가
//   재시작 루프에 빠지지 않게 DB 는 보지 않음.
// - GET /api/health             : DB 까지 확인 (readiness). DB 가 안 되면 503 → 트래픽에서 제외.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const live = new URL(req.url).searchParams.get("probe") === "live";
  if (live) return NextResponse.json({ ok: true });
  try {
    // DB 가 죽어 있으면 커넥션 풀 대기(기본 10초) 후 실패. k8s 프로브는 timeoutSeconds 를
    // 넘기면 그 자체로 실패 처리하므로 readiness 판정엔 문제없음 (deployment.yaml 참고).
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, db: "up" });
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
}
