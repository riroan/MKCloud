import { ImageResponse } from "next/og";
import { CLOUD_PATH } from "@/lib/brand-icon";
import { SPLASH_SIZES } from "@/lib/splash";

// iOS 홈 화면 앱을 켤 때의 첫 화면 (apple-touch-startup-image). iOS 는 manifest 로 만들어 주지 않고, 기기 해상도와
// 정확히 맞는 이미지가 없으면 빈 화면을 보여준다. 바탕이 앱 배경과 같아 첫 화면까지 이음매가 없다.
export async function GET(req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const found = SPLASH_SIZES.find(([w, h]) => `${w}x${h}` === size);
  if (!found) return new Response("not found", { status: 404 });
  const light = new URL(req.url).searchParams.get("theme") === "light";
  const [width, height] = found;
  const icon = Math.round(width * 0.22);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: light ? "#f3f5f9" : "#0b0e14" }}>
        <svg width={icon} height={icon} viewBox="0 0 24 24">
          <path d={CLOUD_PATH} fill={light ? "#1257c8" : "#7db4ff"} />
        </svg>
      </div>
    ),
    { width, height, headers: { "Cache-Control": "public, max-age=604800" } },
  );
}
