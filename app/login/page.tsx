import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GATE_EMAIL_HEADER } from "@/lib/gate";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/brand-mark";
import { currentSession } from "@/lib/auth-server";

export const metadata = { title: "로그인 · MKCloud" };

// ?error= 는 정해진 코드만 — URL 의 글자를 그대로 띄우면 피싱 문구를 심는 링크를 만들 수 있음
const ERROR_MESSAGES: Record<string, string> = {
  session: "로그인이 끝났어 (비밀번호 변경 또는 다른 기기에서 로그아웃). 다시 로그인해줘.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; gate?: string }>;
}) {
  const { next, error, gate } = await searchParams;
  if (!error && (await currentSession())) redirect("/");
  // Google 로그인 입구를 통과해 왔으면 비밀번호 없이 바로 (끊긴 세션도 여기서 새로 굽는다)
  if (gate !== "0" && (await headers()).get(GATE_EMAIL_HEADER)) {
    redirect(`/login/gate${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }

  return (
    <main className="flex-1 flex flex-col px-6 pt-16 pb-12">
      <div className="flex-1 flex flex-col justify-center max-w-sm w-full mx-auto">
        <BrandMark className="text-heading mb-8" />
        <h1 className="text-display font-bold tracking-tight leading-tight">
          폰에서 맥으로,
          <br />
          맥에서 폰으로.
        </h1>
        <p className="text-body-s text-text-3 mt-3 mb-10">파일도 글도 나에게 보내두면 어느 기기에서든 바로 꺼내 써.</p>
        <LoginForm nextPath={next} initialError={error ? ERROR_MESSAGES[error] : undefined} />
      </div>
      <p className="text-center font-mono text-micro tracking-wider uppercase text-text-4 pb-safe">1인 전용</p>
    </main>
  );
}
