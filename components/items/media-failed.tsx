import { downloadUrl } from "./api";

const pillClass = "rounded-full bg-white/10 px-4 py-2 text-caption font-semibold";

/** 크게 보기에서 못 열었을 때 — 이유와 다시 시도, 그래도 안 되면 할 수 있는 것 */
export function MediaFailed({ id, message, onRetry, open }: { id: number; message: string; onRetry: () => void; /** 내려받는 대신 새 탭에서 */ open?: boolean }) {
  return (
    <div role="alert" className="pointer-events-auto flex flex-col items-center gap-4 px-6 text-center text-body-s text-white/80" onClick={(e) => e.stopPropagation()}>
      <p className="text-balance">{message}</p>
      {/* 사진 보기는 누른 채 미는 것을 가로챈다 — 단추는 빼고 */}
      <div className="flex flex-wrap justify-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={onRetry} className={pillClass}>
          다시 시도
        </button>
        <a href={downloadUrl(id, open)} {...(open ? { target: "_blank", rel: "noopener" } : { download: true })} className={pillClass}>
          {open ? "새 탭에서 열어 보기" : "내려받기"}
        </a>
      </div>
    </div>
  );
}
