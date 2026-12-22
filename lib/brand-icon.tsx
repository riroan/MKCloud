// 앱 아이콘 (icon·apple-icon 공용) — 짙은 바탕에 하늘색 구름.
import { ImageResponse } from "next/og";

export const CLOUD_PATH = "M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.25 18.5H7Z";

export function brandIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b0e14",
        }}
      >
        <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
          <path
            d={CLOUD_PATH}
            fill="#7db4ff"
          />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
