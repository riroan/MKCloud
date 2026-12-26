"use client";

import { useActionState, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { loginAction, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export function LoginForm({ nextPath, initialError }: { nextPath?: string; initialError?: string }) {
  // 제어 입력 — React 19 는 액션이 끝나면 비제어 폼을 비워서, 비밀번호가 틀리면 이메일까지 지워짐
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, formAction, pending] = useActionState(
    async (prev: LoginState, fd: FormData) => {
      // 연결이 끊겨 있으면 던진다 — 그냥 두면 쓰던 화면이 오류 화면으로 바뀐다
      const result = await loginAction(prev, fd).catch((e) => {
        unstable_rethrow(e);
        return null;
      });
      if (!result) return { error: "연결하지 못했어. 인터넷을 확인하고 다시 해줘." };
      if (result.error) setPassword("");
      return result;
    },
    { error: initialError ?? null },
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath ?? ""} />
      <div>
        <Label htmlFor="email">이메일</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <Label htmlFor="password">비밀번호</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-body-s text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" full disabled={pending}>
        {pending ? "로그인 중…" : "로그인"}
      </Button>
    </form>
  );
}
