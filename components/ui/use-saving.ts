"use client";

import { useEffect, useRef, useState } from "react";

/** 저장이 된 것을 보고 창을 닫는다 — 연결이 끊겨 못 했을 때 입력한 것이 사라지지 않게 */
export function useSaving(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  const run = async (save: (isOpen: () => boolean) => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    const ok = await save(() => open.current);
    setBusy(false);
    // 기다리는 사이 직접 닫고 다른 창을 열었으면 그 창은 건드리지 않는다
    if (ok && open.current) onClose();
  };
  return { busy, run };
}
