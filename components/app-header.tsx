import Link from "next/link";
import { ArrowLeft, Settings, Trash2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { iconButtonClass } from "@/components/ui/button";

// 위쪽 고정 헤더. 홈에서는 로고, 하위 화면에서는 뒤로 가기 + 제목.
export function AppHeader({ title, children }: { title?: string; children?: React.ReactNode }) {
  return (
    <header
      style={{
        paddingTop: "max(env(safe-area-inset-top), 0.625rem)",
        paddingLeft: "max(env(safe-area-inset-left), 1rem)",
        paddingRight: "max(env(safe-area-inset-right), 1rem)",
      }}
      className="sticky top-0 z-30 border-b border-line pb-2.5 backdrop-blur-md bg-[color-mix(in_oklab,var(--color-app)_85%,transparent)]"
    >
      <div className="mx-auto flex h-9 w-full max-w-3xl items-center gap-2">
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
        <div className="ml-auto flex items-center gap-1">
          {children}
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
