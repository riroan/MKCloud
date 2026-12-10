import Link from "next/link";
import { ArrowLeft, FolderClosed, MessageCircle, Settings, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { iconButtonClass } from "@/components/ui/button";

// 위쪽 고정 헤더. 주 화면에서는 로고 + 보기 전환, 하위 화면에서는 뒤로 가기 + 제목.
const VIEWS = [
  { key: "chat", href: "/", label: "채팅", icon: MessageCircle },
  { key: "files", href: "/files", label: "파일", icon: FolderClosed },
] as const;

export function AppHeader({ title, view }: { title?: string; view?: "chat" | "files" }) {
  return (
    <header
      style={{
        paddingTop: "max(env(safe-area-inset-top), 0.625rem)",
        paddingLeft: "max(env(safe-area-inset-left), 1rem)",
        paddingRight: "max(env(safe-area-inset-right), 1rem)",
      }}
      className="sticky top-0 z-30 border-b border-line pb-2.5 backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
    >
      {/* 폴더 보기는 본문이 더 넓다 — 헤더도 같은 폭으로 맞춤 */}
      <div className={cn("mx-auto flex h-9 w-full items-center gap-2", view === "files" ? "max-w-5xl" : "max-w-3xl")}>
        {title ? (
          <>
            <Link href="/" aria-label="뒤로" className={iconButtonClass}>
              <ArrowLeft className="w-5 h-5" aria-hidden />
            </Link>
            <h1 className="text-title font-semibold">{title}</h1>
          </>
        ) : (
          <Link href="/" aria-label="홈으로" className="tap-target">
            <BrandMark className="text-title" />
          </Link>
        )}
        {/* 보기 전환: 채팅(시간순) ↔ 파일(폴더) */}
        {view && (
          <nav aria-label="보기" className="ml-3 flex rounded-full bg-elevated p-0.5">
            {VIEWS.map((v) => (
              <Link
                key={v.key}
                href={v.href}
                aria-current={view === v.key ? "page" : undefined}
                className={cn(
                  "pressable flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-medium",
                  view === v.key ? "bg-surface text-text shadow-sm" : "text-text-3 hover:text-text",
                )}
              >
                <v.icon className="w-3.5 h-3.5" aria-hidden />
                {v.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1">
          {!title && (
            <>
              <Link href="/trash" aria-label="휴지통" title="휴지통" className={iconButtonClass}>
                <Trash2 className="w-[18px] h-[18px]" aria-hidden />
              </Link>
              <Link href="/settings" aria-label="설정" title="설정" className={iconButtonClass}>
                <Settings className="w-[18px] h-[18px]" aria-hidden />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
