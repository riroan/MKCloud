import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Download, ExternalLink, Lock } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KindIcon } from "@/components/kind-icon";
import { isGif, previewKind } from "@/lib/file-kind";
import { findShared } from "@/lib/files";
import { formatBytes, formatDate, itemTitle, splitLinks } from "@/lib/format";
import { CopyButton } from "./copy-button";
import { UnlockNote } from "./unlock-note";

// 머리말과 본문이 같은 항목을 한 번만 찾게
const sharedFile = cache(findShared);

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> };

// 메신저에 링크를 붙였을 때 보이는 미리보기 — 무엇인지 알 수 있게 이름과 그림을. 비밀번호가 걸린 것은 아무것도 알리지 않는다.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const file = await sharedFile(token);
  // 주소를 아는 사람만 보라고 준 링크 — 검색에 걸리지 않게
  const robots = { index: false, follow: false };
  if (!file || file.sharePassword !== null) return { title: "공유된 파일 · MKCloud", robots };
  // 글은 내용을 적지 않는다 — 메신저 서버에 남아 공유를 꺼도 지울 수 없다
  const title = file.text !== null ? "공유된 메모" : file.name;
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  const pictured = file.kind === "image" || (file.kind === "video" && file.width !== null);
  return {
    title: `${title} · MKCloud`,
    robots,
    openGraph: {
      title,
      description: file.text !== null ? "눌러서 보기" : `공유된 파일 · ${formatBytes(Number(file.size))}`,
      siteName: "MKCloud",
      ...(pictured && host && { images: [{ url: `${proto}://${host}/s/${token}/download?view=1` }] }),
    },
  };
}

// ?error= 는 정해진 코드만 문구로 바꾼다
const ERRORS: Record<string, string> = {
  password: "비밀번호가 맞지 않아.",
  limit: "시도가 너무 많아. 10분쯤 뒤에 다시 해줘.",
};

const buttonClass =
  "pressable mt-6 flex min-h-12 w-full items-center py-2 justify-center gap-2 rounded-md bg-accent font-semibold text-accent-ink hover:brightness-110";

const quietButtonClass =
  "pressable mt-2 flex min-h-12 w-full items-center py-2 justify-center gap-2 rounded-md font-semibold text-text-2 hover:bg-elevated hover:text-text";

function PasswordField({ error }: { error?: string }) {
  return (
    <>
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
    </>
  );
}

// 공유 링크 페이지 (로그인 없이 열림). 토큰을 아는 사람만 이 파일 하나를 받을 수 있다.
export default async function SharedPage({
  params,
  searchParams,
}: Props) {
  const { token } = await params;
  const { error } = await searchParams;
  const file = await sharedFile(token);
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
        {/* 그림이 바로 보이면 아이콘은 군더더기 */}
        {media !== "image" && media !== "video" && <KindIcon kind={file.kind} className="mb-4 w-12 h-12" />}
        <h1 className="text-title font-semibold break-words [overflow-wrap:anywhere]">
          {/* 글의 이름은 첫 줄 그대로다 — 잠겨 있으면 이름부터 가린다 */}
          {locked ? `비밀번호가 걸린 ${file.text !== null ? "메모" : "파일"}` : itemTitle(file)}
        </h1>
        {!locked && (
          <p className="mt-1 text-caption tabular-nums text-text-3">
            {formatBytes(Number(file.size))} · {formatDate(file.createdAt.toISOString())}
          </p>
        )}
        {file.shareExpiresAt && (
          <p className="mt-1 text-caption text-text-3">{formatDate(file.shareExpiresAt.toISOString())}까지 받을 수 있어</p>
        )}
        {media === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={viewSrc} alt={file.name} className="mt-4 max-h-[60vh] w-full rounded-md bg-elevated object-contain" />
        )}
        {media === "video" && <video src={src} poster={file.width !== null ? `/s/${token}/download?view=1` : undefined} controls playsInline preload="metadata" className="mt-4 max-h-[60vh] w-full rounded-md bg-black" />}
        {media === "audio" && <audio src={src} controls preload="metadata" className="mt-4 w-full" />}
        {/* 비밀번호가 걸려 있으면 내용도 미리 보여주지 않는다 */}
        {file.text !== null && !locked && (
          <p className="mt-4 max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-md bg-elevated p-3 text-body-s text-text-2 [overflow-wrap:anywhere]">
            {splitLinks(file.text).map((part, i) =>
              part.type === "link" ? (
                <a key={i} href={part.value} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
                  {part.value}
                </a>
              ) : (
                part.value
              ),
            )}
          </p>
        )}
        {locked ? (
          file.text !== null ? (
            <UnlockNote action={`/s/${token}/download`} copyClass={buttonClass}>
              <PasswordField error={error} />
              <button type="submit" className={buttonClass}>
                <Lock className="w-5 h-5" aria-hidden />
                열기
              </button>
            </UnlockNote>
          ) : (
            <form method="post" action={`/s/${token}/download`} className="mt-5">
              <PasswordField error={error} />
              <button type="submit" className={buttonClass}>
                <Download className="w-5 h-5" aria-hidden />
                내려받기
              </button>
            </form>
          )
        ) : (
          <>
            {/* PDF 는 받지 않고 브라우저에서 바로 */}
            {preview === "pdf" && (
              <a href={src} target="_blank" rel="noopener" className={buttonClass}>
                <ExternalLink className="w-5 h-5" aria-hidden />
                바로 보기
              </a>
            )}
            {file.text !== null && <CopyButton text={file.text} className={buttonClass} />}
            <a href={`/s/${token}/download`} className={file.text === null && preview !== "pdf" ? buttonClass : quietButtonClass}>
              <Download className="w-5 h-5" aria-hidden />
              {file.text === null ? "내려받기" : "파일로 받기"}
            </a>
          </>
        )}
      </div>
      <BrandMark className="mt-8 text-caption text-text-3" />
    </main>
  );
}
