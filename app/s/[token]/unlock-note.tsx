"use client";

import { useState } from "react";
import { NoteText } from "@/components/items/note-text";
import { CopyButton } from "./copy-button";

/**
 * 비밀번호가 걸린 메모 — 맞으면 그 자리에서 보여주고 복사하게 한다 (.txt 로 내려받으면 폰에서 찾아 열기 번거롭다).
 * children 은 비밀번호 칸. 스크립트가 없으면 그 폼 그대로 내려받기가 된다.
 */
export function UnlockNote({ action, children, copyClass }: { action: string; children: React.ReactNode; copyClass: string }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (text !== null)
    return (
      <>
        <NoteText text={text} className="mt-4 max-h-[50vh]" />
        <CopyButton text={text} className={copyClass} />
      </>
    );
  return (
    <form
      method="post"
      action={action}
      className="mt-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const body = new URLSearchParams({ password: String(new FormData(e.currentTarget).get("password") ?? "") });
        setBusy(true);
        setError(null);
        try {
          const res = await fetch(action, { method: "POST", body });
          // 틀리면 이 페이지로 되돌려 보낸다 (?error=)
          const failed = new URL(res.url).searchParams.get("error");
          if (failed) setError(failed === "limit" ? "시도가 너무 많아. 10분쯤 뒤에 다시 해줘." : "비밀번호가 맞지 않아.");
          else if (res.ok) setText(await res.text());
          else setError("더는 열 수 없는 링크야.");
        } catch {
          setError("연결하지 못했어. 인터넷을 확인하고 다시 해줘.");
        }
        setBusy(false);
      }}
    >
      {children}
      {error && (
        <p role="alert" className="mt-2 text-body-s text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
