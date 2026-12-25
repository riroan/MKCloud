import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { BootDone } from "@/components/boot-done";
import { BOOT_SCRIPT } from "@/lib/boot-script";
import { SPLASH_SIZES } from "@/lib/splash";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });
// 코드·주소 표시용 — 첫 화면에는 거의 안 쓰여 미리 받지 않는다
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "MKCloud",
  description: "내 기기 사이에서 파일과 텍스트를 주고받는 개인 클라우드",
  // iOS "홈 화면에 추가" — 주소창 없는 앱처럼 열림
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "MKCloud",
    // 아이폰 기기별 시작 화면 (app/splash/[size])
    startupImage: SPLASH_SIZES.flatMap(([w, h, cw, ch]) =>
      (["dark", "light"] as const).map((theme) => ({
        url: `/splash/${w}x${h}?theme=${theme}`,
        media: `(prefers-color-scheme: ${theme}) and (device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)`,
      })),
    ),
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0e14" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5f9" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // 글 쓰는 칸에 포커스할 때 키보드가 화면을 밀지 않고 줄이게 (작성 칸이 키보드 위에 붙음)
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="min-h-dvh flex flex-col">
        {children}
        <BootDone />
      </body>
    </html>
  );
}
