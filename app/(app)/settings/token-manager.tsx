"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Trash2 } from "lucide-react";
import { api } from "@/components/items/api";
import { copyText } from "@/components/items/clipboard";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";

export type TokenRow = { id: number; name: string; createdAt: string; lastUsedAt: string | null };

// 업로드 전용 토큰 관리 + 아이폰 단축어 설정 안내.
export function TokenManager({ tokens }: { tokens: TokenRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  // 방금 만든 토큰 원문 — 이 화면을 벗어나면 다시 볼 수 없다
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const endpoint = typeof window === "undefined" ? "/api/inbox" : `${window.location.origin}/api/inbox`;

  const create = async () => {
    setBusy(true);
    try {
      const { token } = await api<{ token: string }>("/api/tokens", "POST", { name: name.trim() || "아이폰 단축어" });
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
    try {
      await api(`/api/tokens/${id}`, "DELETE");
      router.refresh();
    } catch {
      toast("지우지 못했어", "error");
    }
  };

  const copy = async (text: string) => toast((await copyText(text)) ? "복사했어" : "복사하지 못했어");

  return (
    <div className="space-y-4">
      <p className="text-body-s text-text-2">
        앱을 열지 않고 공유 버튼에서 바로 보내려면 단축어 앱에 아래 주소와 토큰을 넣어. 이 토큰으로는 올리기만 되고, 목록을 보거나
        지울 수는 없어.
      </p>

      {fresh && (
        <div className="rounded-md border border-accent/40 bg-accent/10 p-3">
          <p className="text-caption font-semibold text-accent">새 토큰 — 지금만 볼 수 있어. 복사해 둬.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all font-mono text-caption">{fresh}</code>
            <IconButton label="토큰 복사" onClick={() => copy(fresh)}>
              <Copy className="w-4 h-4" aria-hidden />
            </IconButton>
          </div>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2 pl-3 pr-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-s font-medium">{t.name}</p>
                <p className="font-mono text-micro text-text-3" suppressHydrationWarning>
                  {formatDate(t.createdAt)} 만듦 · {t.lastUsedAt ? `${formatDate(t.lastUsedAt)} 사용` : "아직 안 씀"}
                </p>
              </div>
              <IconButton label={`${t.name} 토큰 지우기`} className="hover:text-danger" onClick={() => remove(t.id)}>
                <Trash2 className="w-4 h-4" aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름 (예: 아이폰 단축어)" aria-label="토큰 이름" maxLength={100} />
        <Button type="submit" variant="tonal" className="h-11" disabled={busy}>
          토큰 만들기
        </Button>
      </form>

      <details className="rounded-md border border-line bg-app px-3 py-2 text-body-s text-text-2">
        <summary className="cursor-pointer font-medium text-text">단축어 만드는 법</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            단축어 앱 → 새 단축어 → 아래 ⓘ 에서 <b>공유 시트에서 보기</b> 켜기 (이미지·미디어·파일·텍스트·URL).
          </li>
          <li>
            동작 <b>URL 콘텐츠 가져오기</b> 추가. URL 은
            <span className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-sm bg-elevated px-2 py-1 font-mono text-caption" suppressHydrationWarning>
                {endpoint}
              </code>
              <IconButton label="주소 복사" onClick={() => copy(endpoint)}>
                <Copy className="w-4 h-4" aria-hidden />
              </IconButton>
            </span>
          </li>
          <li>
            방식 <b>POST</b>, 헤더에 <code className="font-mono text-caption">Authorization</code> ={" "}
            <code className="font-mono text-caption">Bearer 토큰</code>.
          </li>
          <li>
            요청 본문 <b>양식</b> → 필드 추가: 사진·파일은 종류 <b>파일</b>, 값 <b>단축어 입력</b>. 글·링크를 보내려면 이름{" "}
            <code className="font-mono text-caption">text</code> 인 <b>텍스트</b> 필드에 단축어 입력을 넣어.
          </li>
          <li>이제 사진 앱이나 Safari 의 공유 버튼에서 이 단축어를 고르면 바로 올라가.</li>
        </ol>
        <p className="mt-3 text-caption text-text-3">
          양식으로 보내면 서버가 파일을 메모리에 올리므로 아주 큰 영상은 앱에서 올리는 편이 안전해 (앱은 끊겨도 이어 올림).
        </p>
      </details>
    </div>
  );
}
