import type { MetadataRoute } from "next";

// 홈 화면에 추가했을 때의 이름·아이콘·실행 방식
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MKCloud",
    short_name: "MKCloud",
    description: "내 기기 사이에서 파일과 텍스트를 주고받는 개인 클라우드",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#0b0e14",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
