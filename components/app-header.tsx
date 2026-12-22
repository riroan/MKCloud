import Link from "next/link";
import { ArrowLeft, FolderClosed, MessageCircle, Settings, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { HeaderSizer } from "@/components/header-sizer";
import { iconButtonClass } from "@/components/ui/button";

// 위쪽 고정 헤더. 주 화면에서는 로고 + 보기 전환, 하위 화면에서는 뒤로 가기 + 제목.
const VIEWS = [
  { key: "chat", href: "/", label: "채팅", icon: MessageCircle },
  { key: "files", href: "/files", label: "파일", icon: FolderClosed },
] as const;

export function AppHeader({ title, view, narrow }: { title?: string; view?: "chat" | "files"; narrow?: boolean }) {
  return (
    <header
      data-app-header
      style={{
        paddingTop: "max(env(safe-area-inset-top), 0.625rem)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
      className={cn(
        "sticky top-0 z-30 pb-2.5 backdrop-blur-xl bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]",
        // 바로 아래에 필터·도구 줄이 붙는 화면에서는 둘을 한 덩어리로 (선은 그 줄 아래에만)
        !view && "border-b border-line",
      )}
    >
      <HeaderSizer />
      {/* 화면 낭독기용 제목 — 눈으로는 보기 전환이 제목 구실을 한다 */}
      {!title && <h1 className="sr-only">{VIEWS.find((v) => v.key === view)?.label ?? "MKCloud"}</h1>}
      {/* 본문 폭은 화면마다 다르다 — 헤더도 같은 폭으로 맞춤 */}
      <div className={cn("@container mx-auto flex min-h-9 w-full items-center gap-2 px-3", view === "files" ? "max-w-5xl" : narrow ? "max-w-xl" : "max-w-3xl")}>
        {title ? (
          <>
            <Link href="/" aria-label="뒤로" className={iconButtonClass}>
              <ArrowLeft className="w-5 h-5" aria-hidden />
            </Link>
            <h1 className="min-w-0 truncate text-title font-semibold">{title}</h1>
          </>
        ) : (
          <Link href="/" aria-label="MKCloud 홈으로" className="tap-target flex shrink-0 items-center rounded-md px-1">
            <BrandMark className="text-title" compact={!!view} />
          </Link>
        )}
        {/* 보기 전환: 채팅(시간순) ↔ 파일(폴더) */}
        {view && (
          <nav aria-label="보기" className="ml-1 flex min-w-0 rounded-full bg-elevated p-0.5 sm:ml-3">
            {VIEWS.map((v) => (
              <Link
                key={v.key}
                href={v.href}
                // 반대쪽 보기를 미리 받아 둔다 — 누르면 기다림 없이 바뀐다 (그사이 바뀐 건 useLiveRefresh 가 다시 받는다)
                prefetch={view === v.key ? false : true}
                aria-current={view === v.key ? "page" : undefined}
                className={cn(
                  "pressable flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-caption font-medium leading-tight",
                  view === v.key ? "bg-surface text-text shadow-sm" : "text-text-3 hover:text-text",
                )}
              >
                <v.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {/* 자리가 모자라면(아주 좁은 화면·큰 글자) 아이콘만 — 줄바꿈하거나 옆 버튼을 밀어내지 않게 */}
                <span className="sr-only truncate @[21rem]:not-sr-only">{v.label}</span>
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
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
