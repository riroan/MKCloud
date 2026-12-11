import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { logoutAction } from "../actions";
import { logoutEverywhereAction } from "./actions";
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

  return (
    <>
      <AppHeader title="설정" />
      <main className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-4 pb-safe">
        <Section title="저장 공간">
          <p className="font-mono text-heading font-semibold tabular-nums">
            {formatBytes(total)} <span className="text-body-s font-normal text-text-3">/ {formatBytes(usage.capacity)}</span>
          </p>
          <div
            role="meter"
            aria-label="저장 공간 사용량"
            aria-valuemin={0}
            aria-valuemax={usage.capacity}
            aria-valuenow={total}
            aria-valuetext={`${formatBytes(total)} / ${formatBytes(usage.capacity)}`}
            className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-elevated"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: pct(usage.used) }} />
            <div className="h-full rounded-full bg-text-4" style={{ width: pct(usage.trash) }} />
          </div>
          <dl className="mt-3 flex gap-5 text-caption text-text-3">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
              <dt>보관 중</dt>
              <dd className="font-mono text-text-2">{formatBytes(usage.used)}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-text-4" aria-hidden />
              <dt>휴지통</dt>
              <dd className="font-mono text-text-2">{formatBytes(usage.trash)}</dd>
            </div>
          </dl>
          {kinds.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-line pt-4">
              {kinds.map((k) => (
                <li key={k.kind}>
                  {/* 누르면 그 종류만 모아 본다 */}
                  <Link
                    href={`/?kind=${k.kind}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-0.5 text-body-s transition-colors hover:bg-elevated"
                  >
                    <KindIcon kind={k.kind} className="h-7 w-7" />
                    <span className="flex-1 text-text-2">{KIND_LABELS[k.kind] ?? "기타"}</span>
                    <span className="font-mono text-caption text-text-3">{k.count}개</span>
                    <span className="w-20 text-right font-mono text-caption tabular-nums">{formatBytes(k.size)}</span>
                  </Link>
                </li>
              ))}
            </ul>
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
            <form action={logoutEverywhereAction}>
              <Button type="submit" variant="danger">
                모든 기기에서 로그아웃
              </Button>
            </form>
          </div>
        </Section>
      </main>
    </>
  );
}
