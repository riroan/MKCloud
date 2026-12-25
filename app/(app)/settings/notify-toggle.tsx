"use client";

import { useState, useSyncExternalStore } from "react";
import { notifySupported, onPhone, setNotify, useNotifyEnabled } from "@/components/items/notify";

const noop = () => () => {};

// 이 기기에서 알림 켜기·끄기. 켤 때 브라우저 권한을 묻는다.
export function NotifyToggle() {
  const on = useNotifyEnabled();
  const supported = useSyncExternalStore(noop, notifySupported, () => true);
  const [denied, setDenied] = useState(false);

  if (!supported)
    return (
      <p className="text-body-s text-text-3">
        {onPhone() ? "폰은 앱을 벗어나면 멈춰서 알림을 받을 수 없어. 맥에서 켜 두면 폰에서 보낸 걸 알려줘." : "이 브라우저는 알림을 지원하지 않아."}
      </p>
    );
  return (
    <>
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-body-s">다른 기기에서 보내면 알림</span>
          <span className="block text-caption text-text-3">MKCloud 탭이 열려 있고 다른 창을 보고 있을 때. 이 기기에만 적용돼.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={async (e) => {
            const want = e.target.checked;
            if (want && Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") {
              setDenied(true);
              return;
            }
            setDenied(false);
            setNotify(want);
          }}
          className="switch"
        />
      </label>
      {denied && <p className="mt-2 text-caption text-danger">브라우저에서 알림이 막혀 있어 — 주소창의 사이트 설정에서 알림을 허용해줘.</p>}
    </>
  );
}
