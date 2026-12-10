import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KindIcon } from "@/components/kind-icon";
import { prisma } from "@/lib/db";
import { formatBytes, formatDate } from "@/lib/format";

export const metadata = { title: "공유된 파일 · MKCloud" };

// 공유 링크 페이지 (로그인 없이 열림). 토큰을 아는 사람만 이 파일 하나를 받을 수 있다.
export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const file = await prisma.file.findFirst({
    where: { shareToken: token, deletedAt: null },
    select: { name: true, size: true, kind: true, text: true, createdAt: true },
  });
  if (!file) notFound();

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6">
        <KindIcon kind={file.kind} className="w-12 h-12" />
        <h1 className="mt-4 text-title font-semibold break-all">{file.name}</h1>
        <p className="mt-1 font-mono text-caption text-text-3">
          {formatBytes(Number(file.size))} · {formatDate(file.createdAt.toISOString())}
        </p>
        {file.text !== null && (
          <p className="mt-4 max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-elevated p-3 text-body-s text-text-2">
            {file.text}
          </p>
        )}
        <a
          href={`/s/${token}/download`}
          className="pressable mt-6 flex h-12 items-center justify-center gap-2 rounded-md bg-accent font-semibold text-accent-ink hover:brightness-110"
        >
          <Download className="w-5 h-5" aria-hidden />
          내려받기
        </a>
      </div>
      <BrandMark className="mt-8 text-caption text-text-3" />
    </main>
  );
}
