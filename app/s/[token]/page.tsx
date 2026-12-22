import { notFound } from "next/navigation";
import { Download, Lock } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KindIcon } from "@/components/kind-icon";
import { isGif, previewKind } from "@/lib/file-kind";
import { findShared } from "@/lib/files";
import { formatBytes, formatDate } from "@/lib/format";

export const metadata = { title: "공유된 파일 · MKCloud" };

// ?error= 는 정해진 코드만 문구로 바꾼다
const ERRORS: Record<string, string> = {
  password: "비밀번호가 맞지 않아.",
  limit: "시도가 너무 많아. 10분쯤 뒤에 다시 해줘.",
};

const buttonClass =
  "pressable mt-6 flex min-h-12 w-full items-center py-2 justify-center gap-2 rounded-md bg-accent font-semibold text-accent-ink hover:brightness-110";

// 공유 링크 페이지 (로그인 없이 열림). 토큰을 아는 사람만 이 파일 하나를 받을 수 있다.
export default async function SharedPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;
  const file = await findShared(token);
  if (!file) notFound();
  const locked = file.sharePassword !== null;
  // 사진·영상·음악은 받기 전에 바로 볼 수 있게 (비밀번호가 걸려 있으면 보여주지 않는다)
  const preview = !locked && file.text === null ? previewKind(file.name) : null;
  const media = preview === "image" || preview === "video" || preview === "audio" ? preview : null;
  const src = `/s/${token}/download?inline=1`;
  // 폰 사진 원본은 수 MB — 보기에는 화면에 맞춘 것으로 (HEIC 도 이렇게 보인다). GIF 는 움직이게 원본
  const viewSrc = isGif(file.name) ? src : `/s/${token}/download?view=1`;

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
      <div className={`w-full rounded-xl border border-line bg-surface p-6 ${media === "image" || media === "video" ? "max-w-lg" : "max-w-sm"}`}>
        <KindIcon kind={file.kind} className="w-12 h-12" />
        <h1 className="mt-4 text-title font-semibold break-all">{file.name}</h1>
        <p className="mt-1 text-caption tabular-nums text-text-3">
          {formatBytes(Number(file.size))} · {formatDate(file.createdAt.toISOString())}
        </p>
        {file.shareExpiresAt && (
          <p className="mt-1 text-caption text-text-3">{formatDate(file.shareExpiresAt.toISOString())}까지 받을 수 있어</p>
        )}
        {media === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={viewSrc} alt={file.name} className="mt-4 max-h-[60vh] w-full rounded-md bg-elevated object-contain" />
        )}
        {media === "video" && <video src={src} controls playsInline preload="metadata" className="mt-4 max-h-[60vh] w-full rounded-md bg-black" />}
        {media === "audio" && <audio src={src} controls preload="metadata" className="mt-4 w-full" />}
        {/* 비밀번호가 걸려 있으면 내용도 미리 보여주지 않는다 */}
        {file.text !== null && !locked && (
          <p className="mt-4 max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-elevated p-3 text-body-s text-text-2">
            {file.text}
          </p>
        )}
        {locked ? (
          <form method="post" action={`/s/${token}/download`} className="mt-5">
            <label htmlFor="password" className="mb-1.5 flex items-center gap-1.5 text-caption font-medium text-text-3">
              <Lock className="w-3.5 h-3.5" aria-hidden />
              비밀번호
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="off"
              className="min-h-11 w-full rounded-md border border-line bg-app px-3 py-2 text-body-s focus:border-accent"
            />
            {error && ERRORS[error] && (
              <p role="alert" className="mt-2 text-body-s text-danger">
                {ERRORS[error]}
              </p>
            )}
            <button type="submit" className={buttonClass}>
              <Download className="w-5 h-5" aria-hidden />
              내려받기
            </button>
          </form>
        ) : (
          <a href={`/s/${token}/download`} className={buttonClass}>
            <Download className="w-5 h-5" aria-hidden />
            내려받기
          </a>
        )}
      </div>
      <BrandMark className="mt-8 text-caption text-text-3" />
    </main>
  );
}
