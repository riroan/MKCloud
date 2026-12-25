"use client";

import { useState } from "react";
import { Lock } from "lucide-react";

export function PasswordField({ error }: { error?: string }) {
  // 맞는 비밀번호를 넣으면 이 페이지는 그대로인 채 내려받기만 시작된다 — 새로 쓰기 시작하면 앞의 "틀렸어" 는 지운다
  const [typed, setTyped] = useState(false);
  return (
    <>
      <label htmlFor="password" className="mb-1.5 flex items-center gap-1.5 text-caption font-medium text-text-3">
        <Lock className="w-3.5 h-3.5" aria-hidden />
        비밀번호
      </label>
      <input
        id="password"
        name="password"
        type="password"
        required
        autoComplete="off"
        onInput={() => setTyped(true)}
        className="min-h-11 w-full rounded-md border border-line bg-app px-3 py-2 text-body-s focus:border-accent"
      />
      {error && !typed && (
        <p role="alert" className="mt-2 text-body-s text-danger">
          {error}
        </p>
      )}
    </>
  );
}
