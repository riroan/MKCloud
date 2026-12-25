"use client";

import { useEffect } from "react";
import { BOOT_TRIES, BOOT_UP } from "@/lib/boot-script";

/** 앱이 움직이기 시작했다고 알린다 (lib/boot-script.ts) */
export function BootDone() {
  useEffect(() => {
    Object.assign(window, { [BOOT_UP]: true });
    try {
      sessionStorage.removeItem(BOOT_TRIES);
    } catch {
      // 저장 공간을 못 쓰는 브라우저
    }
  }, []);
  return null;
}
