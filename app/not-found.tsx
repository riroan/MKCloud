import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-mono text-caption text-text-3">404</p>
      <h1 className="text-heading font-semibold">여긴 아무것도 없어</h1>
      <p className="text-body-s text-text-3">링크가 꺼졌거나 파일이 지워졌을 수 있어.</p>
      <Link href="/" className="mt-2 text-body-s text-accent underline underline-offset-4">
        홈으로
      </Link>
    </main>
  );
}
