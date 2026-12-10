import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { logoutAction } from "../actions";
import { logoutEverywhereAction } from "./actions";
import { PasswordForm } from "./password-form";
import { currentSession, requireUserIdOrLogin } from "@/lib/auth-server";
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
  const [usage, session] = await Promise.all([getUsage(userId), currentSession()]);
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
