"use client";

import { useActionState } from "react";
import { changePasswordAction, type PasswordState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function PasswordForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState<PasswordState, FormData>(changePasswordAction, { error: null });
  return (
    <form action={formAction} className="space-y-3">
      {/* 비밀번호 관리자가 어느 계정인지 알 수 있게 */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <Label htmlFor="current">현재 비밀번호</Label>
        <Input id="current" name="current" type="password" required autoComplete="current-password" />
      </div>
      <div>
        <Label htmlFor="next">새 비밀번호 (8자 이상)</Label>
        <Input id="next" name="next" type="password" required minLength={8} autoComplete="new-password" />
      </div>
      {state.error && (
        <p role="alert" className="text-body-s text-danger">
          {state.error}
        </p>
      )}
      {state.done && (
        <p role="status" className="text-body-s text-ok">
          바꿨어. 다른 기기는 다시 로그인해야 해.
        </p>
      )}
      <Button type="submit" variant="tonal" disabled={pending}>
        {pending ? "바꾸는 중…" : "비밀번호 바꾸기"}
      </Button>
    </form>
  );
}
