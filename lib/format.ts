// 표시용 포맷터 (서버·클라이언트 공용, 순수 함수).

const UNITS = ["B", "KB", "MB", "GB", "TB"];

/** 1536 → "1.5 KB". 1024 진법. B 는 소수 없이, 그 위는 100 미만이면 소수 1자리. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const text = unit === 0 || value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
  return `${text} ${UNITS[unit]}`;
}

/** 남은 시간(초) → "5초" · "2분" · "1시간 3분" (올림) */
export function formatEta(seconds: number): string {
  const s = Math.ceil(seconds);
  if (s < 60) return `${s}초`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`;
}

/** "오늘 14:05" · "어제" · "3월 2일" · "2023. 3. 2." (Asia/Seoul 기준) */
export function formatDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const today = day(now);
  if (day(d) === today) {
    return `오늘 ${d.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })}`;
  }
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return "어제";
  const sameYear = day(d).slice(0, 4) === today.slice(0, 4);
  return d.toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    ...(sameYear ? { month: "long", day: "numeric" } : { year: "numeric", month: "numeric", day: "numeric" }),
  });
}

const SEOUL = "Asia/Seoul";

/** 날짜 구분선용 키 ("2026-12-10", Asia/Seoul 기준) */
export function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", { timeZone: SEOUL });
}

/** 시간순 목록을 날짜(서울)별 묶음으로 — 순서는 그대로 */
export function groupByDay<T extends { createdAt: string }>(items: T[]): { key: string; items: T[] }[] {
  const days: { key: string; items: T[] }[] = [];
  for (const item of items) {
    const key = dayKey(item.createdAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(item);
    else days.push({ key, items: [item] });
  }
  return days;
}

/** 날짜 구분선 문구: "오늘" · "어제" · "12월 3일 목요일" · "2023년 3월 2일" */
export function dayLabel(iso: string, now = new Date()): string {
  const key = dayKey(iso);
  const today = dayKey(now.toISOString());
  if (key === today) return "오늘";
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return "어제";
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: SEOUL,
    ...(sameYear ? { month: "long", day: "numeric", weekday: "long" } : { year: "numeric", month: "long", day: "numeric" }),
  });
}

/** "14:05" */
export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("ko-KR", { timeZone: SEOUL, hour: "2-digit", minute: "2-digit", hour12: false });
}

export type TextPart = { type: "text" | "link"; value: string };

/** 글 속 http(s) 주소를 링크 조각으로 나눔. 문장 끝 구두점은 링크에서 뺀다. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const re = /https?:\/\/[^\s<>"']+/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    let url = m[0];
    const trailing = /[.,!?;:)\]}]+$/.exec(url);
    if (trailing) url = url.slice(0, -trailing[0].length);
    if (!url) continue;
    const start = m.index;
    if (start > last) parts.push({ type: "text", value: text.slice(last, start) });
    parts.push({ type: "link", value: url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}
