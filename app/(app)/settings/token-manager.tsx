"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Copy, Trash2 } from "lucide-react";
import { api } from "@/components/items/api";
import { copyText } from "@/components/items/clipboard";
import { Button, IconButton } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm-button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDate, quoted } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TokenRow = { id: number; name: string; scope: string; createdAt: string; lastUsedAt: string | null };

const SCOPE_LABELS: Record<string, string> = {
  upload: "보내기만",
  read: "읽기",
  full: "전체",
};
// 고른 권한으로 무엇을 할 수 있는지 — 고르는 칸 아래에 그것만 보여준다
const SCOPE_HINTS: Record<string, string> = {
  upload: "올리기만 돼. 목록은 못 봐 — 아이폰 단축어에 알맞아.",
  read: "목록 보기와 내려받기만 돼.",
  full: "고치기·옮기기·지우기까지 다 돼.",
};

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-md border border-line bg-app px-3 pb-3 text-body-s text-text-2 [&:not([open])]:pb-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium text-text [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-text-3 transition-transform group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}

const noopSubscribe = () => () => {};

// API 토큰 관리 + 아이폰 단축어·다른 서비스에서 쓰는 법.
export function TokenManager({ tokens }: { tokens: TokenRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [scope, setScope] = useState("upload");
  // 방금 만든 토큰 원문 — 이 화면을 벗어나면 다시 볼 수 없다
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 서버에서 그릴 땐 주소를 모르므로, 화면에 붙은 뒤 브라우저 주소로 다시 그린다
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
  const endpoint = `${origin}/api/inbox`;

  const create = async () => {
    setBusy(true);
    try {
      const fallback = scope === "upload" ? "아이폰 단축어" : "API";
      const { token } = await api<{ token: string }>("/api/tokens", "POST", { name: name.trim() || fallback, scope });
      setFresh(token);
      setName("");
      router.refresh();
    } catch {
      toast("토큰을 만들지 못했어", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    await api(`/api/tokens/${id}`, "DELETE");
    router.refresh();
  };

  const copy = async (text: string) => toast((await copyText(text)) ? "복사했어" : "복사하지 못했어");

  return (
    <div className="space-y-4">
      <p className="text-body-s text-text-2">로그인 없이 단축어나 다른 서비스에서 보내고 받을 때 써.</p>

      {fresh && (
        <div className="rounded-md border border-accent/40 bg-accent/10 p-3">
          <p className="text-caption font-semibold text-accent">새 토큰 — 지금만 볼 수 있어. 복사해 둬.</p>
          <code className="mt-2 block break-all font-mono text-caption">{fresh}</code>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy(fresh)}>
              토큰 복사
            </Button>
            {/* 단축어의 헤더 칸에 그대로 붙여넣게 */}
            <Button size="sm" variant="tonal" onClick={() => copy(`Bearer ${fresh}`)}>
              헤더 값으로 복사
            </Button>
          </div>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2 pl-3 pr-1.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-body-s font-medium">
                  <span className="truncate">{t.name}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-sm px-1.5 text-micro font-semibold",
                      t.scope === "full" ? "bg-danger/15 text-danger" : "bg-elevated text-text-3",
                    )}
                  >
                    {SCOPE_LABELS[t.scope] ?? t.scope}
                  </span>
                </p>
                <p className="text-micro tabular-nums text-text-3" suppressHydrationWarning>
                  {formatDate(t.createdAt)} 만듦 · {t.lastUsedAt ? `${formatDate(t.lastUsedAt)} 사용` : "아직 안 씀"}
                </p>
              </div>
              <Confirm
                title="토큰을 지울까?"
                description={`${quoted(t.name, "을", "를")} 쓰는 단축어·서비스가 바로 멈추고, 되돌릴 수 없어.`}
                action="지우기"
                onConfirm={() => remove(t.id)}
              >
                {(ask) => (
                  <IconButton label={`${t.name} 토큰 지우기`} className="hover:text-danger" onClick={ask}>
                    <Trash2 className="w-4 h-4" aria-hidden />
                  </IconButton>
                )}
              </Confirm>
            </li>
          ))}
        </ul>
      )}

      <form
        // 폰에서는 이름 칸이 한 줄을 다 쓰고 권한·버튼이 아랫줄로 — 글자가 커도 칸이 찌그러지지 않게
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름 (예: 아이폰 단축어)" aria-label="토큰 이름" maxLength={100} className="sm:w-auto sm:flex-1" />
        <span className="relative flex shrink-0">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="권한"
            className="min-h-11 appearance-none rounded-md border border-line bg-app py-2 pl-3 pr-9 text-body-s focus:border-accent"
          >
            {Object.entries(SCOPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
        </span>
        <Button type="submit" variant="tonal" className="min-h-11 shrink-0" disabled={busy}>
          토큰 만들기
        </Button>
        <p className="w-full text-caption text-text-3" aria-live="polite">
          {SCOPE_HINTS[scope]}
        </p>
      </form>

      <Fold title="다른 서비스에서 쓰기 (API)">
        <p>
          SDK 없이 HTTP 로 부르면 돼. 헤더 <code className="font-mono text-caption">Authorization: Bearer 토큰</code>, 응답은 JSON.
          주소 목록은 README 의 API 절에.
        </p>
        <pre className="mt-2 overflow-x-auto rounded-sm bg-elevated p-2 font-mono text-micro leading-relaxed">
          {`# 목록 (읽기)
curl -H "Authorization: Bearer $TOKEN" "${origin}/api/files?limit=20"

# 내려받기 (읽기)
curl -o a.pdf -H "Authorization: Bearer $TOKEN" ${origin}/api/files/42/download

# 올리기 (보내기만 이상)
curl -H "Authorization: Bearer $TOKEN" --data-binary @a.pdf "${origin}/api/inbox?name=a.pdf"`}
        </pre>
      </Fold>

      <Fold title="단축어 만드는 법">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            단축어 앱 → 새 단축어 → 아래 ⓘ 에서 <b>공유 시트에서 보기</b> 켜기 (이미지·미디어·파일·텍스트·URL).
          </li>
          <li>
            동작 <b>URL 콘텐츠 가져오기</b> 추가. URL 은
            <span className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-sm bg-elevated px-2 py-1 font-mono text-caption">
                {endpoint}
              </code>
              <IconButton label="주소 복사" onClick={() => copy(endpoint)}>
                <Copy className="w-4 h-4" aria-hidden />
              </IconButton>
            </span>
          </li>
          <li>
            방식 <b>POST</b>, 헤더에 <code className="font-mono text-caption">Authorization</code> ={" "}
            <code className="font-mono text-caption">Bearer 토큰</code> (만든 직후의 <b>헤더 값으로 복사</b>).
          </li>
          <li>
            요청 본문 <b>양식</b> → 필드 추가: 사진·파일은 종류 <b>파일</b>, 이름 <code className="font-mono text-caption">file</code>, 값 <b>단축어 입력</b>. 글·링크를 보내려면 이름{" "}
            <code className="font-mono text-caption">text</code> 인 <b>텍스트</b> 필드에 단축어 입력을 넣어.
          </li>
          <li>이제 사진 앱이나 Safari 의 공유 버튼에서 이 단축어를 고르면 바로 올라가.</li>
        </ol>
        <p className="mt-3 text-caption text-text-3">
          양식으로 보내면 서버가 파일을 메모리에 올리므로 아주 큰 영상은 앱에서 올리는 편이 안전해 (앱은 끊겨도 이어 올림).
        </p>
      </Fold>
    </div>
  );
}
