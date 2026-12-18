import { NextResponse } from "next/server";

/**
 * 같은 사이트 안으로 리디렉트. Location 을 상대 주소로 둔다 (브라우저가 지금 주소 기준으로 푼다).
 * req.url 로 절대 주소를 만들면 컨테이너 안 주소(https://0.0.0.0:3000)가 나가 버린다.
 */
export function redirectTo(path: string, status = 307): NextResponse {
  return new NextResponse(null, { status, headers: { Location: path } });
}
