"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useBlankEntries } from "@/components/ui/back-close";
import { iconButtonClass } from "@/components/ui/button";

// 앱 안에서 화면을 옮긴 횟수. 0 이면 이 화면으로 바로 들어온 것이라 돌아갈 데가 없다
let hops = 0;
let last: string | undefined;

/** 화면을 옮긴 걸 센다 (layout 에 둔다) */
export function CountHops() {
  const pathname = usePathname();
  useBlankEntries();
  useEffect(() => {
    if (last !== undefined && last !== pathname) hops++;
    last = pathname;
  }, [pathname]);
  return null;
}

/** 첫 화면이 뜬 뒤인지 — 새로 고치거나 주소로 연 첫 화면이면 false */
export const hasStarted = () => last !== undefined;

const STUCK_MS = 600;

/** 설정·휴지통의 "←" — 보던 폴더나 대화로 돌아간다. 홈 화면에 둔 앱에는 브라우저의 뒤로 단추가 없다 */
export function BackLink() {
  const router = useRouter();
  return (
    <Link
      href="/"
      aria-label="뒤로"
      className={iconButtonClass}
      onNavigate={(e) => {
        // 뒤로 간 것도 옮긴 것으로 세니, 브라우저가 알려 주면 정말 앞 화면이 있는지도 본다 (없으면 앱 밖으로 나간다)
        if (hops === 0 || (window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack === false) return;
        e.preventDefault();
        const from = location.href;
        router.back();
        // 돌아갈 데가 없었으면
        setTimeout(() => location.href === from && router.push("/"), STUCK_MS);
      }}
    >
      <ArrowLeft className="w-5 h-5" aria-hidden />
    </Link>
  );
}
