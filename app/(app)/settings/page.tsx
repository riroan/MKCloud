import { Trash2 } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { logoutAction } from "../actions";
import { LogoutEverywhere } from "./logout-everywhere";
import { NotifyToggle } from "./notify-toggle";
import { PasswordForm } from "./password-form";
import { TokenManager } from "./token-manager";
import { currentSession, requireUserIdOrLogin } from "@/lib/auth-server";
import { KindIcon } from "@/components/kind-icon";
import { KIND_LABELS } from "@/lib/file-kind";
import { prisma } from "@/lib/db";
import { getUsage } from "@/lib/files";
import { formatBytes } from "@/lib/format";

export const metadata = { title: "설정 · MKCloud" };

const KIND_COLORS: Record<string, string> = Object.fromEntries(
  ["image", "video", "audio", "doc", "archive", "code", "other"].map((k) => [k, `var(--color-kind-${k})`]).concat([["note", "var(--color-accent)"]]),
);

// 비우면 돌아올 자리 — "기타" 의 회색과 헷갈리지 않게 빗금으로
const TRASH_FILL = "repeating-linear-gradient(135deg, var(--color-line-2) 0 2px, var(--color-elevated) 2px 5px)";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <h2 className="mb-3 text-body-s font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const userId = await requireUserIdOrLogin();
  const [usage, session, byKind, tokens] = await Promise.all([
    getUsage(userId),
    currentSession(),
    prisma.file.groupBy({ by: ["kind"], where: { userId, deletedAt: null }, _sum: { size: true }, _count: true }),
    prisma.apiToken.findMany({ where: { userId }, orderBy: { id: "asc" }, select: { id: true, name: true, scope: true, createdAt: true, lastUsedAt: true } }),
  ]);
  const kinds = byKind
    .map((k) => ({ kind: k.kind, size: Number(k._sum.size ?? 0), count: k._count }))
    .sort((a, b) => b.size - a.size);
  const email = session?.email ?? "";
  const total = usage.used + usage.trash;
  const pct = (n: number) => `${Math.min(100, (n / usage.capacity) * 100)}%`;

  const visible = (n: number) => n / usage.capacity > 0.003;

  return (
    <>
      <AppHeader title="설정" narrow />
      <main className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-4 pb-safe">
        <Section title="저장 공간">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-heading font-semibold tabular-nums">{formatBytes(Math.max(0, usage.capacity - total))} 남음</span>
            <span className="text-caption tabular-nums text-text-3">
              {formatBytes(total)} / {formatBytes(usage.capacity)}
            </span>
          </p>
          <div
            role="meter"
            aria-label="저장 공간 사용량"
            aria-valuemin={0}
            aria-valuemax={usage.capacity}
            aria-valuenow={total}
            aria-valuetext={`${formatBytes(total)} / ${formatBytes(usage.capacity)}`}
            className="mt-3 flex h-3 gap-px overflow-hidden rounded-full bg-elevated"
          >
            {/* 아래 목록의 아이콘과 같은 색 — 무엇이 자리를 차지하는지.
                막대에서 티도 안 날 만큼 작은 건 뺀다 (최소 너비로 그리면 줄무늬가 되어 비율이 거짓말이 된다) */}
            {kinds.filter((k, i) => k.size > 0 && (i === 0 || visible(k.size))).map((k) => (
              <div key={k.kind} className="h-full min-w-[2px]" style={{ width: pct(k.size), background: KIND_COLORS[k.kind] ?? KIND_COLORS.other }} />
            ))}
            {visible(usage.trash) && <div className="h-full min-w-[2px]" style={{ width: pct(usage.trash), background: TRASH_FILL }} />}
          </div>
          {kinds.length > 0 && (
            <ul className="@container mt-4 space-y-2 border-t border-line pt-4">
              {kinds.map((k) => (
                <li key={k.kind}>
                  {/* 누르면 그 종류만 모아 본다 */}
                  <Link
                    href={`/?kind=${k.kind}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-0.5 text-body-s transition-colors hover:bg-elevated"
                  >
                    <KindIcon kind={k.kind} className="h-7 w-7" />
                    <span className="flex-1 whitespace-nowrap text-text-2">{KIND_LABELS[k.kind] ?? "기타"}</span>
                    <span className="whitespace-nowrap text-caption tabular-nums text-text-3 @max-[14rem]:hidden">{k.count.toLocaleString()}개</span>
                    <span className="min-w-16 whitespace-nowrap text-right text-caption tabular-nums">{formatBytes(k.size)}</span>
                  </Link>
                </li>
              ))}
              {usage.trash > 0 && (
                <li>
                  <Link href="/trash" className="-mx-2 flex items-center gap-3 rounded-md px-2 py-0.5 text-body-s transition-colors hover:bg-elevated">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-2" style={{ background: TRASH_FILL }} aria-hidden>
                      <Trash2 className="h-1/2 w-1/2" />
                    </span>
                    <span className="flex-1 text-text-2">휴지통</span>
                    <span className="min-w-16 whitespace-nowrap text-right text-caption tabular-nums">{formatBytes(usage.trash)}</span>
                  </Link>
                </li>
              )}
            </ul>
          )}
          {usage.used > 0 && (
            <Link href="/files?all=1&sort=size" className="mt-3 inline-flex min-h-9 items-center text-body-s font-medium text-accent hover:underline">
              큰 파일부터 보기
            </Link>
          )}
        </Section>

        <Section title="알림">
          <NotifyToggle />
        </Section>

        <Section title="API 토큰 (단축어·다른 서비스)">
          <TokenManager
            tokens={tokens.map((t) => ({
              id: t.id,
              name: t.name,
              scope: t.scope,
              createdAt: t.createdAt.toISOString(),
              lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
            }))}
          />
        </Section>

        <Section title="비밀번호">
          <PasswordForm email={email} />
        </Section>

        <Section title="계정">
          <p className="mb-3 text-body-s text-text-2">{email}</p>
          <div className="flex flex-wrap gap-2">
            <form action={logoutAction}>
              <Button type="submit" variant="tonal">
                로그아웃
              </Button>
            </form>
            <LogoutEverywhere />
          </div>
        </Section>
      </main>
    </>
  );
}
