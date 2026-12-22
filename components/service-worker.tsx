"use client";

import { useEffect } from "react";

/** 오프라인 화면을 위한 서비스 워커 등록 (app/sw.js). 첫 화면을 방해하지 않게 다 그린 뒤에. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {}), 2000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
