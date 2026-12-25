"use client";

import { useEffect, useState, type ComponentType } from "react";
import type { FileItem } from "@/lib/files";
import { MediaFailed } from "./media-failed";

type ViewProps = { item: FileItem; onFailed: (code: boolean) => void };

// 한 번 받은 것은 계속 쓴다
let loaded: ComponentType<ViewProps> | null = null;

/**
 * PDF 를 그리는 코드는 커서 PDF 를 열 때만 받는다. next/dynamic 을 쓰면 그걸 못 받았을 때(연결이 끊겼거나, 앱을 켜 둔 동안
 * 새 버전이 배포돼 옛 조각이 없어졌을 때) 화면 전체가 오류 화면이 되고 다시 받지도 않아서, 여기서 직접 받는다.
 */
export function PdfPreview({ item }: { item: FileItem }) {
  const [View, setView] = useState(() => loaded);
  const [tries, setTries] = useState(0);
  // code: 파일이 아니라 앱의 조각을 못 받았다
  const [failed, setFailed] = useState<{ code: boolean } | null>(null);

  useEffect(() => {
    if (View) return;
    let stopped = false;
    import("./pdf-view").then(
      (m) => {
        loaded = m.default;
        if (!stopped) setView(() => m.default);
      },
      () => !stopped && setFailed({ code: true }),
    );
    return () => {
      stopped = true;
    };
  }, [View, tries]);

  const retry = () => {
    // 다시 해도 앱 조각이 없으면 새 버전이 나온 것이다 — 앱을 새로 연다
    if (failed?.code && tries > 0 && navigator.onLine) return location.reload();
    setFailed(null);
    setTries((n) => n + 1);
  };

  if (failed) {
    const message = failed.code ? "PDF 보기를 불러오지 못했어 — 연결을 확인해줘" : "열지 못했어 — 손상됐거나 연결이 끊겼을 수 있어";
    return <MediaFailed id={item.id} message={message} onRetry={retry} open />;
  }
  if (!View) return <p className="text-body-s text-white/60">불러오는 중…</p>;
  return <View key={tries} item={item} onFailed={(code) => setFailed({ code })} />;
}
