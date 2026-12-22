"use client";

import { useState } from "react";

/** 값이 비어도 마지막 값을 돌려준다 — 다이얼로그가 닫히는 동안(사라지는 애니메이션) 내용이 먼저 비지 않게 */
export function useKeep<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value);
  if (value !== null && value !== kept) setKept(value);
  return value ?? kept;
}
