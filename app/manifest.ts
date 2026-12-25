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
    // 맥에 앱으로 설치하면 파인더의 "다음으로 열기 → MKCloud" 로 바로 보낸다 (받는 쪽은 components/items/use-launch.ts)
    file_handlers: [
      {
        action: "/",
        accept: {
          "image/*": [".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif", ".avif", ".svg", ".tif", ".tiff", ".bmp", ".psd"],
          "video/*": [".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm"],
          "audio/*": [".mp3", ".m4a", ".wav", ".aac", ".flac", ".ogg"],
          "application/pdf": [".pdf"],
          "application/zip": [".zip", ".7z", ".rar", ".tar", ".gz", ".dmg"],
          "application/msword": [".doc", ".docx", ".hwp", ".hwpx", ".pages"],
          "application/vnd.ms-excel": [".xls", ".xlsx", ".numbers"],
          "application/vnd.ms-powerpoint": [".ppt", ".pptx", ".key"],
          "text/plain": [".txt", ".md", ".csv", ".json", ".log"],
        },
      },
    ],
    launch_handler: { client_mode: "focus-existing" }, // 열려 있는 창이 받는다
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
