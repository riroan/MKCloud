import { goLogin } from "@/lib/go-login";

// JSON API 호출. 세션이 끊겼으면(401) 로그인 화면으로 보낸다.
export async function api<T = unknown>(url: string, method = "GET", body?: object): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    goLogin();
    throw new Error("unauthenticated");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "failed");
  return res.json();
}

export const downloadUrl = (id: number, inline = false) => `/api/files/${id}/download${inline ? "?inline=1" : ""}`;
