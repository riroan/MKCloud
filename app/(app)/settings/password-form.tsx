"use client";

import { useActionState, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { changePasswordAction, type PasswordState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function PasswordForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState<PasswordState, FormData>(
    (prev, fd) =>
      changePasswordAction(prev, fd).catch((e) => {
        unstable_rethrow(e);
        return { error: "연결하지 못했어. 인터넷을 확인하고 다시 해줘." };
      }),
    { error: null },
  );
  const [open, setOpen] = useState(false);
  // 바꾸고 나면 다시 접는다. 결과는 접힌 채로 보인다
  const [seen, setSeen] = useState(state);
  // 지난번 결과가 다시 펼치거나 접을 때 또 보이지 않게
  const [stale, setStale] = useState(false);
  const toggle = (to: boolean) => {
    setOpen(to);
    setStale(true);
  };
  if (seen !== state) {
    setSeen(state);
    setStale(false);
    if (state.done) setOpen(false);
  }

  if (!open) {
    return (
      <div className="space-y-3">
        {state.done && !stale && (
          <p role="status" className="text-body-s text-ok">
            바꿨어. 다른 기기는 다시 로그인해야 해.
          </p>
        )}
        <Button type="button" variant="tonal" onClick={() => toggle(true)}>
          비밀번호 바꾸기
        </Button>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-3">
      {/* 비밀번호 관리자가 어느 계정인지 알 수 있게 */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <Label htmlFor="current">현재 비밀번호</Label>
        <Input id="current" name="current" type="password" required autoFocus autoComplete="current-password" />
      </div>
      <div>
        <Label htmlFor="next">새 비밀번호 (8자 이상)</Label>
        <Input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" />
      </div>
      {state.error && !stale && (
        <p role="alert" className="text-body-s text-danger">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="tonal" disabled={pending}>
          {pending ? "바꾸는 중…" : "바꾸기"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => toggle(false)}>
          취소
        </Button>
      </div>
    </form>
  );
}
