"use client";

import { useEffect, useState, type ComponentType } from "react";
import type { FileItem } from "@/lib/files";
import { downloadUrl } from "./api";

type ViewProps = { item: FileItem; onFailed: (code: boolean) => void };

const pillClass = "rounded-full bg-white/10 px-4 py-2 text-caption font-semibold";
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
    return (
      <div role="alert" className="flex flex-col items-center gap-4 px-6 text-center text-body-s text-white/80" onClick={(e) => e.stopPropagation()}>
        {failed.code ? "PDF 보기를 불러오지 못했어 — 연결을 확인해줘" : "열지 못했어 — 손상됐거나 연결이 끊겼을 수 있어"}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={retry} className={pillClass}>
            다시 시도
          </button>
          <a href={downloadUrl(item.id, true)} target="_blank" rel="noopener" className={pillClass}>
            새 탭에서 열어 보기
          </a>
        </div>
      </div>
    );
  }
  if (!View) return <p className="text-body-s text-white/60">불러오는 중…</p>;
  return <View key={tries} item={item} onFailed={(code) => setFailed({ code })} />;
}
