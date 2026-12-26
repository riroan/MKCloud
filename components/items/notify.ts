"use client";

import { useSyncExternalStore } from "react";

// 다른 기기에서 보낸 항목 알림 (이 브라우저에만 저장). 탭이 열려 있고 가려져 있을 때만 띄운다.
const KEY = "mkcloud-notify";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** 폰은 앱을 벗어나는 순간 화면이 멈춰서, 켜 두어도 알림이 올 수 없다 (서버가 따로 밀어 주는 웹 푸시가 있어야 한다) */
export const onPhone = () => /iPhone|iPod|Android/.test(navigator.userAgent);

export const notifySupported = () => typeof window !== "undefined" && "Notification" in window && !onPhone();

/** 켜 두었고 권한도 있는지 */
export function notifyEnabled(): boolean {
  return notifySupported() && Notification.permission === "granted" && localStorage.getItem(KEY) === "1";
}

export function setNotify(on: boolean) {
  localStorage.setItem(KEY, on ? "1" : "0");
  listeners.forEach((l) => l());
}

export function useNotifyEnabled(): boolean {
  return useSyncExternalStore(subscribe, notifyEnabled, () => false);
}
